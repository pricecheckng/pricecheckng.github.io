-- Switch: private.sync_own_stats() now publishes from the collector (no http fetching inside Postgres).
-- The original function is kept as private.sync_own_stats_old. Rollback: sql/switch-rollback.sql
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'sync_own_stats_old') then
    alter function private.sync_own_stats() rename to sync_own_stats_old;
  end if;
end $$;

update private.feed_exchanges set every_min = 12;

create or replace function private.sync_own_stats() returns text language plpgsql security definer set search_path = 'public', 'private' as $$
declare n_ex int; n_m int; n_s int;
begin
  select count(*) into n_ex from private.feed_exchanges where last_status like 'ok%' and last_run > now() - interval '40 minutes';
  if n_ex < 20 then return 'collector: only ' || n_ex || ' exchanges fresh, nothing changed'; end if;
  create temp table if not exists tmp_pub (sym text, coin_id text, src text, px numeric, qv numeric, at timestamptz) on commit drop;
  truncate tmp_pub;
  insert into tmp_pub
  select upper(c.symbol), m.coin_id, m.exchange, m.price_usd, m.volume_usd, f.last_run
  from private.feed_markets_test m
  join private.feed_exchanges f on f.exchange = m.exchange and f.last_status like 'ok%' and f.last_run > now() - interval '40 minutes'
  join public.coins c on c.id = m.coin_id
  where m.price_usd > 0 and m.price_usd <= 1000000000 and m.volume_usd >= 0;

  -- display rows (what the site shows per exchange): same median band as the old save_markets
  with med as (select sym, percentile_cont(0.5) within group (order by px) as p from tmp_pub group by sym)
  insert into private.own_markets (coin_id, exchange, price_usd, volume_usd, updated_at)
  select t.coin_id, t.src, t.px, t.qv, t.at
  from tmp_pub t join med m using (sym) join public.coins b on b.id = t.coin_id
  where t.qv > 0 and t.px between m.p * 0.7 and m.p * 1.3 and m.p between b.price_usd * 0.5 and b.price_usd * 2
  on conflict (coin_id, exchange) do update set price_usd = excluded.price_usd, volume_usd = excluded.volume_usd, updated_at = excluded.updated_at
    where private.own_markets.updated_at < excluded.updated_at;
  get diagnostics n_m = row_count;
  delete from private.own_markets where updated_at < now() - interval '2 days';

  -- per-coin stats: same rules as the old function
  with med as (
    select sym, percentile_cont(0.5) within group (order by px) as p, percentile_cont(0.5) within group (order by qv) as mq, count(*) as cnt from tmp_pub group by sym
  ), good as (
    select v.sym, v.src, v.qv, m.p from tmp_pub v join med m using (sym) where v.px between m.p * 0.7 and m.p * 1.3 and (m.cnt < 5 or m.mq <= 0 or v.qv <= m.mq * 200)
  ), own as (
    select sym, sum(qv) as vol, count(distinct src) as nex, max(p) as p from good group by sym
  ), best as (
    select distinct on (upper(symbol)) id, upper(symbol) as sym, price_usd, circulating_supply, market_cap_usd, volume_24h_usd
    from public.coins where price_usd > 0 and symbol is not null order by upper(symbol), market_cap_rank asc nulls last, id
  )
  insert into private.own_stats (id, symbol, volume_usd, exchanges, price_med, mcap_own, mcap_now, volume_now, updated_at)
  select b.id, b.sym, o.vol, o.nex, o.p, case when b.circulating_supply > 0 then b.price_usd * b.circulating_supply end, b.market_cap_usd, b.volume_24h_usd, now()
  from best b join own o on o.sym = b.sym where o.p between b.price_usd * 0.5 and b.price_usd * 2
  on conflict (id) do update set symbol = excluded.symbol, volume_usd = excluded.volume_usd, exchanges = excluded.exchanges,
    price_med = excluded.price_med, mcap_own = excluded.mcap_own, mcap_now = excluded.mcap_now, volume_now = excluded.volume_now, updated_at = now();
  get diagnostics n_s = row_count;
  return 'collector: ' || n_ex || ' exchanges; market rows touched ' || n_m || '; coins matched ' || n_s;
end $$;
