-- SECOND PROJECT: small hourly cache for the market overview cards (OKX open interest, Altcoin Season). Rollback: sql/p2/extras-rollback.sql
create table if not exists private.oi_now (id int primary key, perp numeric, fut numeric, updated_at timestamptz not null default now());
create table if not exists private.alt_now (id int primary key, idx int, beat int, total int, btc numeric, updated_at timestamptz not null default now());
create table if not exists private.alt_hist (day date primary key, idx int);

create or replace function private.oi_refresh() returns text language plpgsql security definer set search_path = 'public','extensions','private' as $$
declare resp extensions.http_response; p numeric; f numeric;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '15');
  resp := extensions.http_get('https://www.okx.com/api/v5/public/open-interest?instType=SWAP'); if resp.status <> 200 then return 'swap http ' || resp.status; end if;
  select sum(coalesce(nullif(x->>'oiUsd','')::numeric, 0)) into p from jsonb_array_elements((resp.content::jsonb)->'data') x;
  resp := extensions.http_get('https://www.okx.com/api/v5/public/open-interest?instType=FUTURES'); if resp.status <> 200 then return 'futures http ' || resp.status; end if;
  select sum(coalesce(nullif(x->>'oiUsd','')::numeric, 0)) into f from jsonb_array_elements((resp.content::jsonb)->'data') x;
  if coalesce(p, 0) <= 0 then return 'empty swap total'; end if;
  insert into private.oi_now (id, perp, fut, updated_at) values (1, p, coalesce(f, 0), now()) on conflict (id) do update set perp = excluded.perp, fut = excluded.fut, updated_at = now();
  return 'ok perp=' || round(p) || ' fut=' || round(coalesce(f, 0));
end $$;

create or replace function private.alt_refresh() returns text language plpgsql security definer set search_path = 'public','extensions','private' as $$
declare resp extensions.http_response; s text; coins text[] := string_to_array('ETH BNB SOL XRP DOGE ADA TRX AVAX LINK DOT LTC BCH UNI NEAR ATOM XLM ETC FIL APT ARB OP HBAR INJ SUI AAVE ICP POL TON SHIB SEI TIA RUNE ALGO VET GRT MKR IMX STX FET RENDER WLD PEPE LDO CRV SAND MANA AXS EGLD THETA ONDO', ' ');
        k jsonb; a numeric; b numeric; btc numeric; beat int := 0; n int := 0; idx int;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '10');
  resp := extensions.http_get('https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=91'); if resp.status <> 200 then return 'btc http ' || resp.status; end if;
  k := resp.content::jsonb; if jsonb_array_length(k) < 91 then return 'btc short'; end if;
  btc := (k->90->>4)::numeric / (k->0->>4)::numeric - 1;
  foreach s in array coins loop
    begin
      resp := extensions.http_get('https://data-api.binance.vision/api/v3/klines?symbol=' || s || 'USDT&interval=1d&limit=91');
      if resp.status = 200 then k := resp.content::jsonb; if jsonb_array_length(k) >= 91 then n := n + 1; if (k->90->>4)::numeric / (k->0->>4)::numeric - 1 > btc then beat := beat + 1; end if; end if; end if;
    exception when others then null; end;
  end loop;
  if n < 30 then return 'only ' || n || ' coins'; end if;
  idx := round(beat::numeric / n * 100);
  insert into private.alt_now (id, idx, beat, total, btc, updated_at) values (1, idx, beat, n, btc, now()) on conflict (id) do update set idx = excluded.idx, beat = excluded.beat, total = excluded.total, btc = excluded.btc, updated_at = now();
  insert into private.alt_hist (day, idx) values (current_date, idx) on conflict (day) do update set idx = excluded.idx;
  delete from private.alt_hist where day < current_date - 800;
  return 'ok idx=' || idx || ' beat=' || beat || '/' || n;
end $$;
revoke all on function private.oi_refresh(), private.alt_refresh() from public, anon, authenticated;

create or replace function public.extras_get() returns jsonb language sql stable security definer set search_path = 'private' as $$
  select jsonb_build_object(
    'oi', (select to_jsonb(o) - 'id' from private.oi_now o where id = 1),
    'alt', (select to_jsonb(a) - 'id' from private.alt_now a where id = 1),
    'alt_hist', coalesce((select jsonb_agg(jsonb_build_array(day, idx) order by day) from private.alt_hist), '[]'::jsonb)) $$;
revoke all on function public.extras_get() from public;
grant execute on function public.extras_get() to anon, authenticated, service_role;

select cron.unschedule(jobname) from cron.job where jobname in ('oi-refresh', 'alt-refresh');
select cron.schedule('oi-refresh', '40 * * * *', 'select private.oi_refresh()');
select cron.schedule('alt-refresh', '50 */3 * * *', 'select private.alt_refresh()');
