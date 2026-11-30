-- Collector test setup: runs BESIDE the current jobs and writes only to private.feed_markets_test.
-- Nothing the site reads is touched.
create table if not exists private.feed_exchanges (
  exchange text primary key,
  enabled boolean not null default true,
  every_min int not null default 15,
  last_run timestamptz,
  last_status text,
  pair_count int
);
insert into private.feed_exchanges (exchange) values
 ('binance'),('bybit'),('okx'),('kucoin'),('gate'),('mexc'),('bitget'),('htx'),
 ('cryptocom'),('lbank'),('whitebit'),('bitmart'),('coinex'),('poloniex'),('digifinex'),('xt')
on conflict do nothing;

create unlogged table if not exists private.feed_markets_test (
  coin_id text not null,
  exchange text not null,
  price_usd numeric not null,
  volume_usd numeric not null,
  updated_at timestamptz not null default now(),
  primary key (coin_id, exchange)
);

create or replace function public.feed_due(n int default 8)
returns table(exchange text) language sql security definer set search_path = '' as $$
  select f.exchange from private.feed_exchanges f
  where f.enabled and (f.last_run is null or f.last_run < now() - f.every_min * interval '1 minute')
  order by f.last_run nulls first limit n
$$;

create or replace function public.feed_apply(p jsonb)
returns jsonb language plpgsql security definer set search_path = 'public', 'private' as $$
declare ex text := p->>'ex'; n_good int := 0; n_w int := 0; n_del int := 0;
begin
  if ex is null or ex !~ '^[a-z0-9]{2,20}$' then return jsonb_build_object('error', 'bad exchange'); end if;
  if not coalesce((p->>'ok')::boolean, false) then
    update private.feed_exchanges set last_run = now(), last_status = left(coalesce(p->>'err', 'failed'), 120) where exchange = ex;
    return jsonb_build_object('ok', false);
  end if;
  create temp table if not exists tmp_feed_good (coin_id text, px numeric, vol numeric) on commit drop;
  truncate tmp_feed_good;
  insert into tmp_feed_good
  with r as (
    select upper(x->>0) as sym, (x->>1)::numeric as px, (x->>2)::numeric as vol
    from jsonb_array_elements(p->'rows') x
  ), best as (
    select distinct on (upper(symbol)) id, upper(symbol) as sym, price_usd
    from public.coins where price_usd > 0 and symbol is not null
    order by upper(symbol), market_cap_rank asc nulls last, id
  )
  select b.id, r.px, r.vol from r join best b on b.sym = r.sym
  where r.px > 0 and r.vol > 0;
  select count(*) into n_good from tmp_feed_good;
  with ins as (
    insert into private.feed_markets_test (coin_id, exchange, price_usd, volume_usd, updated_at)
    select coin_id, ex, px, vol, now() from tmp_feed_good
    on conflict (coin_id, exchange) do update
      set price_usd = excluded.price_usd, volume_usd = excluded.volume_usd, updated_at = now()
      where abs(feed_markets_test.price_usd - excluded.price_usd) > feed_markets_test.price_usd * 0.0005
         or abs(feed_markets_test.volume_usd - excluded.volume_usd) > feed_markets_test.volume_usd * 0.02
    returning 1
  ) select count(*) into n_w from ins;
  delete from private.feed_markets_test t where t.exchange = ex and t.coin_id not in (select coin_id from tmp_feed_good);
  get diagnostics n_del = row_count;
  update private.feed_exchanges set last_run = now(), last_status = case when n_good = 0 then 'ok but 0 rows' else 'ok' end, pair_count = n_good where exchange = ex;
  return jsonb_build_object('ok', true, 'kept', n_good, 'written', n_w, 'deleted', n_del);
end $$;

revoke all on function public.feed_due(int) from public, anon, authenticated;
revoke all on function public.feed_apply(jsonb) from public, anon, authenticated;
grant execute on function public.feed_due(int) to service_role;
grant execute on function public.feed_apply(jsonb) to service_role;

do $outer$
begin
  if exists (select 1 from pg_extension where extname = 'pg_net') then
    execute $f$
      create or replace function private.call_collect() returns void language plpgsql security definer
      set search_path = 'public', 'private', 'extensions', 'vault' as $b$
      declare s text;
      begin
        select decrypted_secret into s from vault.decrypted_secrets where name = 'push_cron_secret';
        perform net.http_post(url := 'https://lbkpdepqymfjgmoouafv.supabase.co/functions/v1/pcn-collect',
          headers := jsonb_build_object('x-cron-secret', s, 'Content-Type', 'application/json'),
          body := '{}'::jsonb, timeout_milliseconds := 60000);
      end $b$
    $f$;
  else
    execute $f$
      create or replace function private.call_collect() returns void language plpgsql security definer
      set search_path = 'public', 'private', 'extensions', 'vault' as $b$
      declare s text;
      begin
        select decrypted_secret into s from vault.decrypted_secrets where name = 'push_cron_secret';
        perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '60');
        perform extensions.http(('POST', 'https://lbkpdepqymfjgmoouafv.supabase.co/functions/v1/pcn-collect',
          array[extensions.http_header('x-cron-secret', s)], 'application/json', '{}')::extensions.http_request);
      end $b$
    $f$;
  end if;
end $outer$;

select cron.schedule('feed-collect', '*/3 * * * *', 'select private.call_collect()');

-- Step 2: more exchanges (euro, won, baht, yen... quoted) plus the exchange rates they need.
insert into private.feed_exchanges (exchange) values
 ('kraken'),('bitstamp'),('bitfinex'),('bitvavo'),('valr'),('btcturk'),('coinbase'),('bingx'),('phemex'),
 ('bigone'),('pionex'),('bit2me'),('hashkey'),('wazirx'),('bitopro'),('bitso'),('luno'),('upbit'),('bithumb'),
 ('coinone'),('korbit'),('bitkub'),('bitbank'),('foxbit'),('paribu'),('buda'),('deribit')
on conflict do nothing;

create or replace function public.feed_fx() returns jsonb language sql security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(c, r), '{}'::jsonb) from (
    select upper(currency) c, per_usd r from public.fx_rates where per_usd > 0
    union all
    select upper(currency), per_usd from private.fx_more where per_usd > 0
  ) t
$$;
revoke all on function public.feed_fx() from public, anon, authenticated;
grant execute on function public.feed_fx() to service_role;


-- Step 3: exchanges that need many small requests, and the per-coin roll-up (test copy of own_stats).
insert into private.feed_exchanges (exchange) values
 ('btcmarkets'),('bitflyer'),('btcbox'),('coincheck'),('independentreserve'),('coinjar')
on conflict do nothing;

create unlogged table if not exists private.own_stats_test (
  id text primary key, symbol text, volume_usd numeric, exchanges int, price_med numeric,
  mcap_own numeric, mcap_now numeric, volume_now numeric, updated_at timestamptz default now()
);

-- Same maths as sync_own_stats, but reading the collector's rows instead of downloading inside the database.
create or replace function public.feed_rollup_test() returns int language plpgsql security definer set search_path = 'public', 'private' as $$
declare n int;
begin
  with src as (
    select upper(c.symbol) sym, m.exchange src, m.price_usd px, m.volume_usd qv
    from private.feed_markets_test m
    join private.feed_exchanges f on f.exchange = m.exchange and f.last_status like 'ok%' and f.last_run > now() - interval '40 minutes'
    join public.coins c on c.id = m.coin_id
  ), med as (
    select sym, percentile_cont(0.5) within group (order by px) as p, percentile_cont(0.5) within group (order by qv) as mq, count(*) as cnt from src group by sym
  ), good as (
    select v.sym, v.src, v.qv, m.p from src v join med m using (sym) where v.px between m.p * 0.7 and m.p * 1.3 and (m.cnt < 5 or m.mq <= 0 or v.qv <= m.mq * 200)
  ), own as (
    select sym, sum(qv) as vol, count(distinct src) as nex, max(p) as p from good group by sym
  ), best as (
    select distinct on (upper(symbol)) id, upper(symbol) as sym, price_usd, circulating_supply, market_cap_usd, volume_24h_usd
    from public.coins where price_usd > 0 and symbol is not null order by upper(symbol), market_cap_rank asc nulls last, id
  )
  insert into private.own_stats_test (id, symbol, volume_usd, exchanges, price_med, mcap_own, mcap_now, volume_now, updated_at)
  select b.id, b.sym, o.vol, o.nex, o.p, case when b.circulating_supply > 0 then b.price_usd * b.circulating_supply end, b.market_cap_usd, b.volume_24h_usd, now()
  from best b join own o on o.sym = b.sym where o.p between b.price_usd * 0.5 and b.price_usd * 2
  on conflict (id) do update set symbol = excluded.symbol, volume_usd = excluded.volume_usd, exchanges = excluded.exchanges,
    price_med = excluded.price_med, mcap_own = excluded.mcap_own, mcap_now = excluded.mcap_now, volume_now = excluded.volume_now, updated_at = now();
  get diagnostics n = row_count;
  delete from private.own_stats_test where updated_at < now() - interval '30 minutes';
  return n;
end $$;
revoke all on function public.feed_rollup_test() from public, anon, authenticated;
grant execute on function public.feed_rollup_test() to service_role;

-- re-fetch everything soon so the wider rows (all volumes) fill in
update private.feed_exchanges set last_run = null;
