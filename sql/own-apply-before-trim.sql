-- rollback copy: sync_own_apply before write trimming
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
from private.own_stats o where o.id = c.id and o.mcap_own > 0 and o.updated_at > now() - interval '30 minutes';
get diagnostics u1 = row_count;
update public.coins c set price_usd = o.price_med, price_ngn = case when ngn > 0 then o.price_med * ngn else c.price_ngn end, last_updated = now()
from private.own_stats o where o.id = c.id and o.mcap_own > 0 and o.updated_at > now() - interval '30 minutes'
and (c.last_updated is null or c.last_updated < now() - interval '10 minutes');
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
