-- SECOND PROJECT: Live Coin Watch + the "send finished prices to main" step. Rollback: sql/p2/handover-rollback.sql
create unlogged table if not exists private.lcw_raw (sym text, price numeric, vol numeric, cap numeric, chg numeric, rk int, fetched_at timestamptz not null default now());
create unlogged table if not exists private.sent_coins (id text primary key, price numeric, vol numeric, sent_at timestamptz not null default now());
create unlogged table if not exists private.sent_markets (coin_id text not null, exchange text not null, price numeric, vol numeric, sent_at timestamptz not null default now(), primary key (coin_id, exchange));
insert into private.feed_exchanges (exchange, enabled, every_min) values ('lcw', true, 12) on conflict (exchange) do update set every_min = 12, enabled = true;

create or replace function public.feed_lcw_key() returns text language sql security definer set search_path = 'public', 'vault' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'lcw_api_key' limit 1 $$;
create or replace function public.feed_lcw_apply(p jsonb) returns jsonb language plpgsql security definer set search_path = 'public', 'private' as $$
declare n int := coalesce(jsonb_array_length(p->'rows'), 0);
begin
  if not coalesce((p->>'ok')::boolean, false) or n < 500 then
    update private.feed_exchanges set last_run = now(), last_status = left(coalesce(p->>'err', 'only ' || n || ' rows'), 120) where exchange = 'lcw';
    return jsonb_build_object('ok', false, 'rows', n);
  end if;
  truncate private.lcw_raw;
  insert into private.lcw_raw (sym, price, vol, cap, chg, rk)
  select x->>0, nullif(x->>1,'')::numeric, nullif(x->>2,'')::numeric, nullif(x->>3,'')::numeric, nullif(x->>4,'')::numeric, nullif(x->>5,'')::int
  from jsonb_array_elements(p->'rows') x where nullif(x->>0,'') is not null;
  update private.feed_exchanges set last_run = now(), last_status = 'ok', pair_count = n where exchange = 'lcw';
  return jsonb_build_object('ok', true, 'rows', n);
end $$;
revoke all on function public.feed_lcw_key(), public.feed_lcw_apply(jsonb) from public, anon, authenticated;
grant execute on function public.feed_lcw_key(), public.feed_lcw_apply(jsonb) to service_role;

-- Builds the finished rows, keeps only what changed since the last send (or is older than the heartbeat), and posts them to main.
create or replace function private.push_main(p_apply boolean default false) returns text
language plpgsql security definer set search_path = 'public','extensions','private','vault' as $$
declare u text; pk text; sk text; r extensions.http_response; coins jsonb; mk jsonb; fills jsonb; nc int; nm int; res text;
begin
  select decrypted_secret into u  from vault.decrypted_secrets where name = 'main_url';
  select decrypted_secret into pk from vault.decrypted_secrets where name = 'main_pub_key';
  select decrypted_secret into sk from vault.decrypted_secrets where name = 'main_snapshot_key';
  if (select count(*) from private.feed_exchanges where last_status like 'ok%' and last_run > now() - interval '40 minutes') < 20 then
    return 'skipped: fewer than 20 exchanges fresh';
  end if;
  create temp table if not exists tmp_fin (kind text, id text, price numeric, vol numeric, mcap numeric, chg numeric, rank int) on commit drop;
  truncate tmp_fin;
  insert into tmp_fin
  select 'o', o.id, o.price_med, o.volume_usd, o.mcap_own, null, c.market_cap_rank
  from private.own_stats o join private.coins_ref c on c.id = o.id
  where o.mcap_own > 0 and o.updated_at > now() - interval '30 minutes';
  insert into tmp_fin
  with l as (select distinct on (sym) * from private.lcw_raw where fetched_at > now() - interval '60 minutes' and price > 0 and cap > 0 order by sym, rk),
  c as (select distinct on (upper(symbol)) id, upper(symbol) sym, price_usd, market_cap_usd, market_cap_rank
        from private.coins_ref where price_usd > 0 and symbol is not null order by upper(symbol), market_cap_rank asc nulls last, id)
  select 'l', c.id, l.price, l.vol, l.cap, l.chg, c.market_cap_rank
  from c join l on l.sym = c.sym
  where c.id not in (select id from tmp_fin)
  and l.price between c.price_usd * 0.5 and c.price_usd * 2
  and (c.market_cap_usd is null or c.market_cap_usd <= 0 or l.cap between c.market_cap_usd * 0.5 and c.market_cap_usd * 2);
  select coalesce(jsonb_agg(jsonb_build_array(kind, id, price, vol, mcap, chg)), '[]'::jsonb) into fills from tmp_fin where kind = 'l';
  select coalesce(jsonb_agg(jsonb_build_array(f.kind, f.id, f.price, f.vol, f.mcap, f.chg)), '[]'::jsonb), count(*) into coins, nc
  from tmp_fin f left join private.sent_coins s on s.id = f.id
  where s.id is null or s.sent_at < now() - interval '50 minutes'
     or (s.price is distinct from f.price and (coalesce(f.rank, 99999) <= 300 or coalesce(s.price, 0) <= 0 or abs(f.price / s.price - 1) >= 0.001))
     or abs(coalesce(s.vol, 0) - coalesce(f.vol, 0)) > 0.1 * greatest(coalesce(f.vol, 0), 1);
  select coalesce(jsonb_agg(jsonb_build_array(m.coin_id, m.exchange, m.price_usd, m.volume_usd)), '[]'::jsonb), count(*) into mk, nm
  from private.own_markets m left join private.sent_markets s on s.coin_id = m.coin_id and s.exchange = m.exchange
  where m.updated_at > now() - interval '40 minutes'
  and (s.coin_id is null or s.sent_at < now() - interval '30 minutes'
     or abs(m.price_usd / nullif(s.price, 0) - 1) > 0.001 or abs(coalesce(s.vol, 0) - coalesce(m.volume_usd, 0)) > 0.05 * greatest(coalesce(m.volume_usd, 0), 1));
  fills := (select coalesce(jsonb_agg(x->>1), '[]'::jsonb) from jsonb_array_elements(fills) x);
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '100');
  r := extensions.http(('POST', u || '/rest/v1/rpc/prices_import', array[extensions.http_header('apikey', pk)], 'application/json',
        jsonb_build_object('p_key', sk, 'p_coins', coins, 'p_markets', mk, 'p_fill_ids', fills, 'p_apply', p_apply)::text)::extensions.http_request);
  if r.status <> 200 then return 'failed: HTTP ' || r.status || ' ' || left(coalesce(r.content,''), 300); end if;
  res := r.content;
  if p_apply then
    insert into private.sent_coins (id, price, vol, sent_at)
      select (x->>1), nullif(x->>2,'')::numeric, nullif(x->>3,'')::numeric, now() from jsonb_array_elements(coins) x
      on conflict (id) do update set price = excluded.price, vol = excluded.vol, sent_at = excluded.sent_at;
    insert into private.sent_markets (coin_id, exchange, price, vol, sent_at)
      select x->>0, x->>1, nullif(x->>2,'')::numeric, nullif(x->>3,'')::numeric, now() from jsonb_array_elements(mk) x
      on conflict (coin_id, exchange) do update set price = excluded.price, vol = excluded.vol, sent_at = excluded.sent_at;
  end if;
  return 'sent coins ' || nc || ', markets ' || nm || ' -> ' || left(res, 1300);
exception when others then return 'failed: ' || sqlerrm;
end $$;
