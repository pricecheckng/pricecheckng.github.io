-- spreads: edge function pcn-spreads fetches bid/ask; this RPC keeps the original update SQL
create or replace function public.feed_spread_apply(p jsonb, p_apply boolean default true) returns int language plpgsql security definer set search_path = 'public','private' as $$
declare done int := 0;
begin
  create temp table tmp_s (sym text, src text, bid numeric, ask numeric) on commit drop;
  insert into tmp_s select x->>0, x->>1, nullif(x->>2,'')::numeric, nullif(x->>3,'')::numeric from jsonb_array_elements(coalesce(p,'[]'::jsonb)) x;
  delete from tmp_s where bid is null or ask is null or bid <= 0 or ask < bid;
  if p_apply then
    update private.own_markets m
    set spread_pct = case when s.sp <= 10 then round(s.sp, 4) end
    from (select distinct on (t.sym, t.src, c.id) t.sym, t.src, c.id as cid, 100 * (t.ask - t.bid) / ((t.ask + t.bid) / 2) as sp
          from tmp_s t join public.coins c on upper(c.symbol) = t.sym order by t.sym, t.src, c.id, (t.ask - t.bid) desc) s
    where m.coin_id = s.cid and m.exchange = s.src;
    get diagnostics done = row_count;
  else
    select count(*) into done from private.own_markets m
    join (select distinct on (t.sym, t.src, c.id) t.src, c.id as cid from tmp_s t join public.coins c on upper(c.symbol) = t.sym order by t.sym, t.src, c.id) s
      on m.coin_id = s.cid and m.exchange = s.src;
  end if;
  return done;
end $$;
revoke all on function public.feed_spread_apply(jsonb, boolean) from public, anon, authenticated;
grant execute on function public.feed_spread_apply(jsonb, boolean) to service_role;

create or replace function private.call_spreads() returns text language plpgsql security definer set search_path = 'public','private','extensions','vault' as $$
declare s text; g record; rid bigint; i int; nm text; msg text := '';
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'push_cron_secret';
  for i in 0..2 loop
    nm := 'spreads' || i;
    select * into g from private.call_guard where name = nm;
    if found and g.req_id is not null and g.started > now() - interval '120 seconds'
       and not exists (select 1 from net._http_response r where r.id = g.req_id) then
      msg := msg || nm || ' skipped; '; continue;
    end if;
    select net.http_post(url := 'https://lbkpdepqymfjgmoouafv.supabase.co/functions/v1/pcn-spreads',
      headers := jsonb_build_object('x-cron-secret', s, 'content-type', 'application/json'), body := jsonb_build_object('group', i), timeout_milliseconds := 100000) into rid;
    insert into private.call_guard (name, req_id, started) values (nm, rid, now())
    on conflict (name) do update set req_id = excluded.req_id, started = excluded.started;
    msg := msg || nm || ' queued ' || rid || '; ';
  end loop;
  return msg;
end $$;
