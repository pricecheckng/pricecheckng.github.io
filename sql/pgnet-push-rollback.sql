do $$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname='call_send_push_old') then
    drop function private.call_send_push();
    alter function private.call_send_push_old() rename to call_send_push;
  end if;
end $$;
