-- sparklines: coin list + save are tiny RPCs; the edge function pcn-sparks does the fetching
create or replace function public.feed_spark_list(p_batch int) returns table(id text, symbol text, price_usd numeric) language sql security definer set search_path = 'public' as $$
  select t.id, t.symbol, t.price_usd from (
    select distinct on (upper(symbol)) id, symbol, price_usd, market_cap_rank
    from public.coins
    where market_cap_rank is not null and market_cap_rank <= 300 and price_usd > 0 and symbol is not null
    order by upper(symbol), market_cap_rank
  ) t order by t.market_cap_rank offset p_batch * 45 limit 45
$$;
create or replace function public.feed_spark_apply(p jsonb) returns int language plpgsql security definer set search_path = 'public' as $$
declare n int;
begin
  update public.coins c set sparkline = x.pts
  from (select e->>0 as id, e->1 as pts from jsonb_array_elements(p) e) x
  where c.id = x.id and jsonb_typeof(x.pts) = 'array' and jsonb_array_length(x.pts) >= 20;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.feed_spark_list(int), public.feed_spark_apply(jsonb) from public, anon, authenticated;
grant execute on function public.feed_spark_list(int), public.feed_spark_apply(jsonb) to service_role;

create or replace function private.call_sparks() returns text language plpgsql security definer set search_path = 'public','private','extensions','vault' as $$
declare s text; g record; rid bigint;
begin
  select * into g from private.call_guard where name = 'sparks';
  if found and g.req_id is not null and g.started > now() - interval '120 seconds'
     and not exists (select 1 from net._http_response r where r.id = g.req_id) then
    return 'skipped: previous call still running';
  end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'push_cron_secret';
  select net.http_post(url := 'https://lbkpdepqymfjgmoouafv.supabase.co/functions/v1/pcn-sparks',
    headers := jsonb_build_object('x-cron-secret', s, 'content-type', 'application/json'), body := '{}'::jsonb, timeout_milliseconds := 100000) into rid;
  insert into private.call_guard (name, req_id, started) values ('sparks', rid, now())
  on conflict (name) do update set req_id = excluded.req_id, started = excluded.started;
  return 'queued ' || rid;
end $$;
