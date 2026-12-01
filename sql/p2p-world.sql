-- world P2P: the edge function pcn-p2p fetches adverts; these RPCs keep the original cleaning and saving SQL
create or replace function public.feed_p2p_batch(p_batch int default null, p_apply boolean default true) returns jsonb language plpgsql security definer set search_path = 'public','private' as $$
declare cur text[]; nb int; b int; per int := 5;
begin
  select array_agg(currency order by currency) into cur from public.fx_rates where currency not in ('USD','NGN');
  nb := ceil(coalesce(array_length(cur,1),0)::numeric / per);
  if nb = 0 then return jsonb_build_object('batch', 0, 'nb', 0, 'currencies', '[]'::jsonb); end if;
  b := coalesce(p_batch, (floor(extract(epoch from now())/300))::int % nb);
  if p_apply then delete from public.p2p_world_history where at < now() - interval '14 days'; end if;
  return jsonb_build_object('batch', b, 'nb', nb, 'currencies', to_jsonb(cur[b*per+1 : b*per+per]));
end $$;

create or replace function public.feed_p2p_apply(p_cur text, p_rows jsonb, p_apply boolean default true) returns int language plpgsql security definer set search_path = 'public','private' as $$
declare c text := p_cur; n int := 0; v_med numeric;
begin
  create temp table tmp_pw (src text, rs text, price numeric, usdt numeric) on commit drop;
  create temp table tmp_pwr (src text, side text, best numeric, typical numeric, ads int) on commit drop;
  insert into tmp_pw select x->>0, x->>1, nullif(x->>2,'')::numeric, nullif(x->>3,'')::numeric from jsonb_array_elements(coalesce(p_rows,'[]'::jsonb)) x;
  delete from tmp_pw where price is null or usdt is null or price <= 0 or usdt < 30;
  select percentile_cont(0.5) within group (order by price) into v_med from tmp_pw;
  if v_med is null then return 0; end if;
  delete from tmp_pw where price < v_med*0.7 or price > v_med*1.3;
  insert into tmp_pwr
  with lab as (
    select src, rs, case when cnt=2 then case when rn=1 then 'buy' else 'sell' end end as side
    from (select src, rs, count(*) over (partition by src) cnt,
          row_number() over (partition by src order by mm desc, rs) rn
          from (select src, rs, percentile_cont(0.5) within group (order by price) mm from tmp_pw group by src, rs) a) b),
  t as (
    select p.src, l.side, p.price,
      row_number() over (partition by p.src, l.side order by case when l.side='buy' then p.price else -p.price end) rn
    from tmp_pw p join lab l on l.src=p.src and l.rs=p.rs where l.side is not null)
  select src, side, min(price) filter (where rn=1),
    (percentile_cont(0.5) within group (order by price) filter (where rn<=5))::numeric, count(*)::int
  from t group by src, side;
  get diagnostics n = row_count;
  if p_apply and n > 0 then
    insert into public.p2p_world(currency, source, side, best, typical, ads, updated_at)
    select c, src, side, best, typical, ads, now() from tmp_pwr
    on conflict (currency, source, side) do update
      set best=excluded.best, typical=excluded.typical, ads=excluded.ads, updated_at=excluded.updated_at;
    insert into public.p2p_world_history(currency, source, side, typical)
    select c, r.src, r.side, r.typical from tmp_pwr r
    where not exists (select 1 from public.p2p_world_history h where h.currency=c and h.source=r.src and h.side=r.side and h.at > now()-interval '3 hours')
       or abs(r.typical / nullif((select percentile_cont(0.5) within group (order by h.typical) from public.p2p_world_history h
            where h.currency=c and h.source=r.src and h.side=r.side and h.at > now()-interval '3 hours'),0) - 1) <= 0.03;
  end if;
  return n;
end $$;
revoke all on function public.feed_p2p_batch(int, boolean), public.feed_p2p_apply(text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.feed_p2p_batch(int, boolean), public.feed_p2p_apply(text, jsonb, boolean) to service_role;

create or replace function private.call_p2p_world() returns text language plpgsql security definer set search_path = 'public','private','extensions','vault' as $$
declare s text; g record; rid bigint;
begin
  select * into g from private.call_guard where name = 'p2p-world';
  if found and g.req_id is not null and g.started > now() - interval '120 seconds'
     and not exists (select 1 from net._http_response r where r.id = g.req_id) then
    return 'skipped: previous call still running';
  end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'push_cron_secret';
  select net.http_post(url := 'https://lbkpdepqymfjgmoouafv.supabase.co/functions/v1/pcn-p2p',
    headers := jsonb_build_object('x-cron-secret', s, 'content-type', 'application/json'), body := '{}'::jsonb, timeout_milliseconds := 100000) into rid;
  insert into private.call_guard (name, req_id, started) values ('p2p-world', rid, now())
  on conflict (name) do update set req_id = excluded.req_id, started = excluded.started;
  return 'queued ' || rid;
end $$;
