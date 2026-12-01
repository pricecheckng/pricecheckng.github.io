-- send-push: call the Edge Function asynchronously (pg_net) instead of waiting inside Postgres
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname='call_send_push_old') then
    alter function private.call_send_push() rename to call_send_push_old;
  end if;
end $$;
create or replace function private.call_send_push() returns text language plpgsql security definer set search_path = 'public','private','extensions','vault' as $$
declare s text; g record; rid bigint;
begin
  select * into g from private.call_guard where name = 'send-push';
  if found and g.req_id is not null and g.started > now() - interval '60 seconds'
     and not exists (select 1 from net._http_response r where r.id = g.req_id) then
    return 'skipped: previous call still running';
  end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'push_cron_secret';
  select net.http_post(url := 'https://lbkpdepqymfjgmoouafv.supabase.co/functions/v1/swift-function',
    headers := jsonb_build_object('x-cron-secret', s, 'content-type', 'application/json'), body := '{}'::jsonb, timeout_milliseconds := 25000) into rid;
  insert into private.call_guard (name, req_id, started) values ('send-push', rid, now())
  on conflict (name) do update set req_id = excluded.req_id, started = excluded.started;
  return 'queued ' || rid;
end $$;
