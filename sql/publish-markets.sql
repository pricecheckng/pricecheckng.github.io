-- Publish the per-exchange display rows every 3 minutes (right after the collector), so the site's 20-minute freshness window never empties.
-- Only rows of exchanges that ran since the last publish are written (updated_at = exchange's own fetch time).
create or replace function private.publish_markets() returns text language plpgsql security definer set search_path = 'public', 'private' as $$
declare n_ex int; n_m int;
begin
  select count(*) into n_ex from private.feed_exchanges where last_status like 'ok%' and last_run > now() - interval '40 minutes';
  if n_ex < 20 then return 'collector: only ' || n_ex || ' exchanges fresh, nothing changed'; end if;
  create temp table if not exists tmp_pub2 (sym text, coin_id text, src text, px numeric, qv numeric, at timestamptz) on commit drop;
  truncate tmp_pub2;
  insert into tmp_pub2
  select upper(c.symbol), m.coin_id, m.exchange, m.price_usd, m.volume_usd, f.last_run
  from private.feed_markets_test m
  join private.feed_exchanges f on f.exchange = m.exchange and f.last_status like 'ok%' and f.last_run > now() - interval '40 minutes'
  join public.coins c on c.id = m.coin_id
  where m.price_usd > 0 and m.price_usd <= 1000000000 and m.volume_usd >= 0;
  with med as (select sym, percentile_cont(0.5) within group (order by px) as p from tmp_pub2 group by sym)
  insert into private.own_markets (coin_id, exchange, price_usd, volume_usd, updated_at)
  select t.coin_id, t.src, t.px, t.qv, t.at
  from tmp_pub2 t join med m using (sym) join public.coins b on b.id = t.coin_id
  where t.qv > 0 and t.px between m.p * 0.7 and m.p * 1.3 and m.p between b.price_usd * 0.5 and b.price_usd * 2
  on conflict (coin_id, exchange) do update set price_usd = excluded.price_usd, volume_usd = excluded.volume_usd, updated_at = excluded.updated_at
    where private.own_markets.updated_at < excluded.updated_at;
  get diagnostics n_m = row_count;
  return 'published ' || n_m || ' rows from ' || n_ex || ' exchanges';
end $$;
select cron.schedule('feed-publish', '1-58/3 * * * *', 'select private.publish_markets()');
