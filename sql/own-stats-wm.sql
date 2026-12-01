-- price per coin = volume-weighted median of the fresh exchange prices (a tiny or junk source can no longer move it)
CREATE OR REPLACE FUNCTION private.sync_own_stats()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'private'
AS $function$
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
select v.sym, v.src, v.qv, v.px, m.p from tmp_pub v join med m using (sym) where v.px between m.p * 0.7 and m.p * 1.3 and (m.cnt < 5 or m.mq <= 0 or v.qv <= m.mq * 200)
), rk as (
select sym, px, sum(qv) over (partition by sym order by px, src) as cum, sum(qv) over (partition by sym) as tot from good
), wm as (
select distinct on (sym) sym, px as wp from rk where cum >= tot / 2 order by sym, px
), own as (
select g.sym, sum(g.qv) as vol, count(distinct g.src) as nex, case when sum(g.qv) > 0 then max(w.wp) else max(g.p) end as p
from good g left join wm w on w.sym = g.sym group by g.sym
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
end $function$;
