-- SECOND PROJECT (pricecheck-api): shadow copy of the price collector + per-coin roll-up. It computes beside the main project and writes nothing there.
create extension if not exists pg_net;

create table if not exists private.coins_ref (
  id text primary key, symbol text, market_cap_rank int, price_usd numeric, circulating_supply numeric, market_cap_usd numeric, volume_24h_usd numeric);
create table if not exists private.ref_fx (cur text primary key, per_usd numeric);
create table if not exists private.feed_exchanges (
  exchange text primary key, enabled boolean not null default true, every_min int not null default 15,
  last_run timestamptz, last_status text, pair_count int);
create unlogged table if not exists private.feed_markets_test (
  coin_id text not null, exchange text not null, price_usd numeric not null, volume_usd numeric not null,
  updated_at timestamptz not null default now(), primary key (coin_id, exchange));
create unlogged table if not exists private.own_markets (
  coin_id text not null, exchange text not null, price_usd numeric, volume_usd numeric, updated_at timestamptz,
  primary key (coin_id, exchange));
create unlogged table if not exists private.own_stats (
  id text primary key, symbol text, volume_usd numeric, exchanges int, price_med numeric,
  mcap_own numeric, mcap_now numeric, volume_now numeric, updated_at timestamptz default now());
create table if not exists private.call_guard (name text primary key, req_id bigint, started timestamptz);

-- secret the Edge Function must send (created once, never printed)
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'cron_secret');
  end if;
end $$;

create or replace function public.fast_alert_auth(p text) returns boolean language sql security definer set search_path = 'vault' as $$
  select coalesce(p is not null and p = (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'), false)
$$;
create or replace function public.feed_fx() returns jsonb language sql security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(cur, per_usd), '{}'::jsonb) from private.ref_fx where per_usd > 0
$$;
create or replace function public.feed_rollup_test() returns int language sql as $$ select 0 $$;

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
    from private.coins_ref where price_usd > 0 and symbol is not null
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

revoke all on function public.feed_due(int), public.feed_apply(jsonb), public.feed_fx(), public.fast_alert_auth(text), public.feed_rollup_test() from public, anon, authenticated;
grant execute on function public.feed_due(int), public.feed_apply(jsonb), public.feed_fx(), public.fast_alert_auth(text), public.feed_rollup_test() to service_role;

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
join private.coins_ref c on c.id = m.coin_id
where m.price_usd > 0 and m.price_usd <= 1000000000 and m.volume_usd >= 0;
-- display rows (what the site shows per exchange): same median band as the old save_markets
with med as (select sym, percentile_cont(0.5) within group (order by px) as p from tmp_pub group by sym)
insert into private.own_markets (coin_id, exchange, price_usd, volume_usd, updated_at)
select t.coin_id, t.src, t.px, t.qv, t.at
from tmp_pub t join med m using (sym) join private.coins_ref b on b.id = t.coin_id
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
from private.coins_ref where price_usd > 0 and symbol is not null order by upper(symbol), market_cap_rank asc nulls last, id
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

-- copy the coin list, exchange rates and exchange list from the main project (same pattern as pull_snapshot)
create or replace function private.pull_ref() returns text language plpgsql security definer set search_path = 'public','extensions','private','vault' as $$
declare u text; pk text; sk text; r extensions.http_response; j jsonb; n int;
begin
  select decrypted_secret into u  from vault.decrypted_secrets where name = 'main_url';
  select decrypted_secret into pk from vault.decrypted_secrets where name = 'main_pub_key';
  select decrypted_secret into sk from vault.decrypted_secrets where name = 'main_snapshot_key';
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '60');
  r := extensions.http(('POST', u || '/rest/v1/rpc/shadow_ref_export', array[extensions.http_header('apikey', pk)], 'application/json',
        jsonb_build_object('p_key', sk)::text)::extensions.http_request);
  if r.status <> 200 then return 'failed: HTTP ' || r.status || ' ' || left(coalesce(r.content,''), 200); end if;
  j := r.content::jsonb;
  n := jsonb_array_length(coalesce(j->'coins','[]'::jsonb));
  if n < 1000 then return 'failed: too few coins (' || n || '), kept the old copy'; end if;
  delete from private.coins_ref;
  insert into private.coins_ref select e->>0, e->>1, nullif(e->>2,'')::int, nullif(e->>3,'')::numeric, nullif(e->>4,'')::numeric, nullif(e->>5,'')::numeric, nullif(e->>6,'')::numeric
    from jsonb_array_elements(j->'coins') e on conflict (id) do nothing;
  delete from private.ref_fx;
  insert into private.ref_fx select key, value::numeric from jsonb_each_text(j->'fx');
  insert into private.feed_exchanges (exchange, enabled, every_min)
    select x->>'exchange', (x->>'enabled')::boolean, (x->>'every_min')::int from jsonb_array_elements(j->'exchanges') x
    on conflict (exchange) do update set enabled = excluded.enabled, every_min = excluded.every_min;
  return 'ok: ' || n || ' coins';
exception when others then return 'failed: ' || sqlerrm;
end $$;

create or replace function private.call_collect() returns text language plpgsql security definer set search_path = 'public','private','extensions','vault' as $$
declare s text; g record; rid bigint;
begin
  select * into g from private.call_guard where name = 'collect';
  if found and g.req_id is not null and g.started > now() - interval '150 seconds'
     and not exists (select 1 from net._http_response r where r.id = g.req_id) then
    return 'skipped: previous call still running';
  end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'cron_secret';
  select net.http_post(url := 'https://inufnxvilubbsrcusakt.supabase.co/functions/v1/pcn-collect',
    headers := jsonb_build_object('x-cron-secret', s, 'content-type', 'application/json'), body := '{}'::jsonb, timeout_milliseconds := 145000) into rid;
  insert into private.call_guard (name, req_id, started) values ('collect', rid, now())
  on conflict (name) do update set req_id = excluded.req_id, started = excluded.started;
  return 'queued ' || rid;
end $$;
