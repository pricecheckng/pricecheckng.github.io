-- write trimming: skip rewriting rows whose values did not change (heartbeat keeps freshness)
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
price_med = excluded.price_med, mcap_own = excluded.mcap_own, mcap_now = excluded.mcap_now, volume_now = excluded.volume_now, updated_at = now()
where private.own_stats.price_med is distinct from excluded.price_med or private.own_stats.volume_usd is distinct from excluded.volume_usd
or private.own_stats.exchanges is distinct from excluded.exchanges or private.own_stats.mcap_own is distinct from excluded.mcap_own
or private.own_stats.updated_at < now() - interval '10 minutes';
get diagnostics n_s = row_count;
return 'collector: ' || n_ex || ' exchanges; market rows touched ' || n_m || '; coins matched ' || n_s;
end $function$;

CREATE OR REPLACE FUNCTION private.sync_own_apply(p_apply boolean DEFAULT false)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'private', 'vault'
AS $function$
declare u3 int := 0; r text; msg text; ngn numeric; cov int; fil int; orph int; u1 int := 0; u2 int := 0; rk text;
begin
r := private.sync_own_stats();
select per_usd into ngn from public.fx_rates where upper(currency) = 'NGN' limit 1;
drop table if exists tmp_lw2;
create temp table tmp_lw2 (sym text, price numeric, vol numeric, cap numeric, chg numeric, rk int) on commit drop;
insert into tmp_lw2 select l.sym, l.price, l.vol, l.cap, l.chg, l.rk from private.lcw_raw l where l.fetched_at > now() - interval '60 minutes';
truncate private.own_fill;
insert into private.own_fill (id, symbol, price, volume_usd, mcap, chg, price_now, mcap_now)
with l as (select distinct on (sym) * from tmp_lw2 where price > 0 and cap > 0 order by sym, rk),
c as (select distinct on (upper(symbol)) id, upper(symbol) sym, price_usd, market_cap_usd
from public.coins where price_usd > 0 and symbol is not null order by upper(symbol), market_cap_rank asc nulls last, id)
select c.id, c.sym, l.price, l.vol, l.cap, l.chg, c.price_usd, c.market_cap_usd
from c join l on l.sym = c.sym
where c.id not in (select id from private.own_stats where mcap_own > 0 and updated_at > now() - interval '30 minutes')
and l.price between c.price_usd * 0.5 and c.price_usd * 2
and (c.market_cap_usd is null or c.market_cap_usd <= 0 or l.cap between c.market_cap_usd * 0.5 and c.market_cap_usd * 2);
select count(*) into cov from private.own_stats where mcap_own > 0 and updated_at > now() - interval '30 minutes';
select count(*) into fil from private.own_fill;
select count(*) into orph from public.coins where id not in (select id from private.own_stats where mcap_own > 0 and updated_at > now() - interval '30 minutes')
and id not in (select id from private.own_fill);
msg := 'own ' || cov || '; live coin watch fills ' || fil || '; left without a source ' || orph;
if p_apply then
perform set_config('pc.own', '1', true);
update public.coins c set volume_24h_usd = o.volume_usd, market_cap_usd = o.mcap_own, own_stats_at = now()
from private.own_stats o where o.id = c.id and o.mcap_own > 0 and o.updated_at > now() - interval '30 minutes'
and (c.own_stats_at is null or c.own_stats_at < now() - interval '20 minutes' or abs(coalesce(c.volume_24h_usd, 0) - coalesce(o.volume_usd, 0)) > 0.1 * greatest(coalesce(o.volume_usd, 0), 1));
get diagnostics u1 = row_count;
update public.coins c set price_usd = o.price_med, price_ngn = case when ngn > 0 then o.price_med * ngn else c.price_ngn end, last_updated = now()
from private.own_stats o where o.id = c.id and o.mcap_own > 0 and o.updated_at > now() - interval '30 minutes'
and (c.last_updated is null or c.last_updated < now() - interval '10 minutes')
and (c.price_usd is distinct from o.price_med or c.last_updated is null or c.last_updated < now() - interval '20 minutes');
get diagnostics u3 = row_count;
update public.coins c set price_usd = f.price, price_ngn = case when ngn > 0 then f.price * ngn else c.price_ngn end,
change_24h_pct = coalesce(f.chg, c.change_24h_pct), volume_24h_usd = coalesce(f.volume_usd, c.volume_24h_usd),
market_cap_usd = f.mcap, last_updated = now(), own_stats_at = now()
from private.own_fill f where f.id = c.id;
get diagnostics u2 = row_count;
rk := private.recalc_ranks();
msg := msg || '; updated own ' || u1 || ' (prices refreshed ' || u3 || '), lcw ' || u2 || '; ' || rk;
end if;
return msg || ' | ' || r;
end $function$;

-- the 7-day chart lines only get a new saved point every 4 hours, so rebuild them every 2 hours instead of every 30 minutes
select cron.alter_job((select jobid from cron.job where jobname = 'own-rebuild'), schedule := '25 */2 * * *');
