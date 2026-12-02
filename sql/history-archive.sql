-- Sends the daily history rows to the archive Edge Function (pcn-archive -> Turso), once a day just after the snapshot.
create or replace function public.history_export(p_days int default 3) returns jsonb language sql security definer set search_path = 'public' as $$
  select jsonb_build_object(
    'coins', coalesce((select jsonb_agg(jsonb_build_array(coin_id, day, price_usd, price_ngn, market_cap_usd, volume_24h_usd, rank)) from public.history_coins_daily where day >= current_date - p_days), '[]'::jsonb),
    'fx',    coalesce((select jsonb_agg(jsonb_build_array(currency, day, per_usd)) from public.history_fx_daily where day >= current_date - p_days), '[]'::jsonb),
    'p2p',   coalesce((select jsonb_agg(jsonb_build_array(currency, source, side, day, typical, samples)) from public.history_p2p_daily where day >= current_date - p_days), '[]'::jsonb))
$$;
revoke all on function public.history_export(int) from public, anon, authenticated;
grant execute on function public.history_export(int) to service_role;

create or replace function private.call_archive(p_days int default 3) returns text language plpgsql security definer set search_path = 'public','private','extensions','vault' as $$
declare s text; g record; rid bigint;
begin
  select * into g from private.call_guard where name = 'archive';
  if found and g.req_id is not null and g.started > now() - interval '120 seconds'
     and not exists (select 1 from net._http_response r where r.id = g.req_id) then
    return 'skipped: previous call still running';
  end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'push_cron_secret';
  select net.http_post(url := 'https://lbkpdepqymfjgmoouafv.supabase.co/functions/v1/pcn-archive',
    headers := jsonb_build_object('x-cron-secret', s, 'content-type', 'application/json'), body := jsonb_build_object('days', p_days), timeout_milliseconds := 100000) into rid;
  insert into private.call_guard (name, req_id, started) values ('archive', rid, now())
  on conflict (name) do update set req_id = excluded.req_id, started = excluded.started;
  return 'queued ' || rid;
end $$;
