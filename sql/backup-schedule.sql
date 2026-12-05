-- Weekly backup (Sunday 03:20 UTC): calls the pcn-backup Edge Function, which copies the user tables to Turso.
create or replace function private.call_backup() returns text language plpgsql security definer set search_path = 'public','private','extensions','vault' as $$
declare s text; g record; rid bigint;
begin
  select * into g from private.call_guard where name = 'backup';
  if found and g.req_id is not null and g.started > now() - interval '300 seconds'
     and not exists (select 1 from net._http_response r where r.id = g.req_id) then
    return 'skipped: previous call still running';
  end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'push_cron_secret';
  select net.http_post(url := 'https://lbkpdepqymfjgmoouafv.supabase.co/functions/v1/pcn-backup',
    headers := jsonb_build_object('x-cron-secret', s, 'content-type', 'application/json'), body := '{}'::jsonb, timeout_milliseconds := 150000) into rid;
  insert into private.call_guard (name, req_id, started) values ('backup', rid, now())
  on conflict (name) do update set req_id = excluded.req_id, started = excluded.started;
  return 'queued ' || rid;
end $$;
revoke all on function private.call_backup() from public, anon, authenticated;
select cron.unschedule(jobname) from cron.job where jobname = 'backup-weekly';
select cron.schedule('backup-weekly', '20 3 * * 0', 'select private.call_backup();');
