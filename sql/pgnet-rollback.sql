do $$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'call_fast_alerts_old') then
    drop function private.call_fast_alerts();
    alter function private.call_fast_alerts_old() rename to call_fast_alerts;
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'call_collect_old') then
    drop function private.call_collect();
    alter function private.call_collect_old() rename to call_collect;
  end if;
end $$;
select cron.alter_job((select jobid from cron.job where jobname = 'fast-alerts'), schedule := '* * * * *');
