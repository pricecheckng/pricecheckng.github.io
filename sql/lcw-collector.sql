-- Live Coin Watch is now fetched by the collector (edge function) into private.lcw_raw.
-- The original private.sync_own_apply is kept as sync_own_apply_old. Rollback: sql/lcw-rollback.sql
insert into private.feed_exchanges (exchange, enabled, every_min) values ('lcw', true, 12) on conflict (exchange) do update set every_min = 12;

create unlogged table if not exists private.lcw_raw (sym text, price numeric, vol numeric, cap numeric, chg numeric, rk int, fetched_at timestamptz not null default now());
revoke all on private.lcw_raw from public, anon, authenticated;

create or replace function public.feed_lcw_key() returns text language sql security definer set search_path = 'public', 'vault' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'lcw_api_key' limit 1
$$;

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
revoke all on function public.feed_lcw_key() from public, anon, authenticated;
revoke all on function public.feed_lcw_apply(jsonb) from public, anon, authenticated;
grant execute on function public.feed_lcw_key() to service_role;
grant execute on function public.feed_lcw_apply(jsonb) to service_role;

do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'sync_own_apply_old') then
    alter function private.sync_own_apply(boolean) rename to sync_own_apply_old;
  end if;
end $$;

create or replace function private.sync_own_apply(p_apply boolean default false) returns text language plpgsql security definer set search_path = 'public', 'extensions', 'private', 'vault' as $function$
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
