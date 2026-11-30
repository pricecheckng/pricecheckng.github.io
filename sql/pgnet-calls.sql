-- Start edge-function calls with pg_net (asynchronous) instead of the http extension (which holds a database connection for the whole call).
create extension if not exists pg_net;

create table if not exists private.call_guard (name text primary key, req_id bigint, started timestamptz not null default now());
revoke all on private.call_guard from public, anon, authenticated;

-- keep the originals for rollback
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'call_fast_alerts_old') then
    alter function private.call_fast_alerts() rename to call_fast_alerts_old;
  end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'call_collect_old') then
    alter function private.call_collect() rename to call_collect_old;
  end if;
end $$;

create or replace function private.call_collect() returns void language plpgsql security definer set search_path = 'public', 'private', 'extensions', 'vault' as $$
declare s text;
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'push_cron_secret';
  perform net.http_post(url := 'https://lbkpdepqymfjgmoouafv.supabase.co/functions/v1/pcn-collect',
    headers := jsonb_build_object('x-cron-secret', s, 'content-type', 'application/json'), body := '{}'::jsonb, timeout_milliseconds := 60000);
end $$;

-- fast-alerts: never two at once. A new call starts only when the previous one has answered (or 150 s have passed).
create or replace function private.call_fast_alerts() returns void language plpgsql security definer set search_path = 'public', 'private', 'extensions', 'vault' as $$
declare s text; g record; rid bigint;
begin
  select * into g from private.call_guard where name = 'fast-alerts';
  if found and g.req_id is not null and g.started > now() - interval '150 seconds'
     and not exists (select 1 from net._http_response r where r.id = g.req_id) then
    return;
  end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'push_cron_secret';
  select net.http_post(url := 'https://lbkpdepqymfjgmoouafv.supabase.co/functions/v1/fast-alerts',
    headers := jsonb_build_object('x-cron-secret', s, 'content-type', 'application/json'), body := '{}'::jsonb, timeout_milliseconds := 140000) into rid;
  insert into private.call_guard (name, req_id, started) values ('fast-alerts', rid, now())
  on conflict (name) do update set req_id = excluded.req_id, started = excluded.started;
end $$;

-- wait (up to 50 s) for a running old-style fast-alerts call to finish, then hand over to the guarded version
do $$ declare i int := 0; begin
  while i < 50 and exists (select 1 from pg_stat_activity where state = 'active' and pid <> pg_backend_pid() and query ilike '%call_fast_alerts%') loop
    perform pg_sleep(1); i := i + 1;
  end loop;
end $$;

-- check every 10 seconds; the guard decides whether to start a call
select cron.alter_job((select jobid from cron.job where jobname = 'fast-alerts'), schedule := '10 seconds');
