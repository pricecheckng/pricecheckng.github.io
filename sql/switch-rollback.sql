-- Go back to the original in-database fetching.
do $$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'sync_own_stats_old') then
    drop function private.sync_own_stats();
    alter function private.sync_own_stats_old() rename to sync_own_stats;
  end if;
end $$;
