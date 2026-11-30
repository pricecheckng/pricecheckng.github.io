do $$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'sync_own_apply_old') then
    drop function private.sync_own_apply(boolean);
    alter function private.sync_own_apply_old(boolean) rename to sync_own_apply;
  end if;
end $$;
