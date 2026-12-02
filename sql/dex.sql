-- DEX prices without the database calling DexScreener: the Edge Function pcn-dex fetches, these two functions list the work and save the result.
create or replace function public.feed_dex_list() returns jsonb language sql security definer set search_path = 'public','private' as $$
  select coalesce(jsonb_agg(jsonb_build_object('chain', chain, 'addrs', addrs)), '[]'::jsonb)
  from (select a.chain, array_agg(distinct a.addr_key) as addrs
        from private.coin_addr a
        where a.id not in (select id from private.own_stats where mcap_own > 0)
        group by a.chain) t
$$;

create or replace function public.feed_dex_apply(p jsonb) returns text language plpgsql security definer set search_path = 'public','extensions','private' as $$
declare ngn numeric; fills int := 0; upd int := 0;
begin
  select per_usd into ngn from public.fx_rates where upper(currency) = 'NGN' limit 1;
  drop table if exists tmp_dx;
  create temp table tmp_dx (chain text, addr_key text, price numeric, liq numeric, vol numeric, chg numeric) on commit drop;
  insert into tmp_dx select e->>0, e->>1, (e->>2)::numeric, (e->>3)::numeric, (e->>4)::numeric, nullif(e->>5,'')::numeric from jsonb_array_elements(p) e;
  delete from tmp_dx where price is null or price <= 0;
  truncate private.dex_fill;
  insert into private.dex_fill (id, symbol, chain, price, volume_usd, chg, liquidity, mcap, price_now, mcap_now)
  with top as (
  select distinct on (chain, addr_key) chain, addr_key, price, liq, chg from tmp_dx order by chain, addr_key, liq desc
  ), agg as (
  select t.chain, t.addr_key, t.price, t.liq, t.chg,
  (select coalesce(sum(d.vol), 0) from tmp_dx d where d.chain = t.chain and d.addr_key = t.addr_key and d.price between t.price * 0.8 and t.price * 1.25) as vol
  from top t
  ), pick as (
  select distinct on (a.id) a.id, g.chain, g.price, sum(g.vol) over (partition by a.id) as vol, g.chg, g.liq
  from private.coin_addr a join agg g on g.chain = a.chain and g.addr_key = a.addr_key
  where g.liq >= 10000 and g.vol > 0
  order by a.id, g.liq desc
  )
  select c.id, upper(c.symbol), p.chain, p.price, p.vol, p.chg, p.liq,
  case when c.market_cap_usd > 0 and c.price_usd > 0 then c.market_cap_usd * p.price / c.price_usd end,
  c.price_usd, c.market_cap_usd
  from pick p join public.coins c on c.id = p.id
  where c.price_usd > 0 and p.price between c.price_usd * 0.3 and c.price_usd * 3
  and c.id not in (select id from private.own_fill);
  select count(*) into fills from private.dex_fill;
  perform set_config('pc.own', '1', true);
  update public.coins c set price_usd = f.price, price_ngn = case when ngn > 0 then f.price * ngn else c.price_ngn end,
  change_24h_pct = coalesce(f.chg, c.change_24h_pct), volume_24h_usd = f.volume_usd,
  market_cap_usd = coalesce(f.mcap, c.market_cap_usd), last_updated = now(), own_stats_at = now()
  from private.dex_fill f
  where f.id = c.id and (c.last_updated is null or c.last_updated < now() - interval '2 hours');
  get diagnostics upd = row_count;
  perform private.recalc_ranks();
  return 'coins priced ' || fills || '; updated ' || upd;
end $$;
revoke all on function public.feed_dex_list(), public.feed_dex_apply(jsonb) from public, anon, authenticated;
grant execute on function public.feed_dex_list(), public.feed_dex_apply(jsonb) to service_role;

create or replace function private.call_dex() returns text language plpgsql security definer set search_path = 'public','private','extensions','vault' as $$
declare s text; g record; rid bigint;
begin
  select * into g from private.call_guard where name = 'dex';
  if found and g.req_id is not null and g.started > now() - interval '150 seconds'
     and not exists (select 1 from net._http_response r where r.id = g.req_id) then
    return 'skipped: previous call still running';
  end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'push_cron_secret';
  select net.http_post(url := 'https://lbkpdepqymfjgmoouafv.supabase.co/functions/v1/pcn-dex',
    headers := jsonb_build_object('x-cron-secret', s, 'content-type', 'application/json'), body := '{}'::jsonb, timeout_milliseconds := 145000) into rid;
  insert into private.call_guard (name, req_id, started) values ('dex', rid, now())
  on conflict (name) do update set req_id = excluded.req_id, started = excluded.started;
  return 'queued ' || rid;
end $$;
