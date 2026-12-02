-- mirror-logos: ask the Edge Function without the database waiting (up to 100 s) on an open connection.
create or replace function private.call_mirror_logos() returns text language plpgsql security definer set search_path = 'public','private','extensions' as $$
declare g record; rid bigint;
begin
  select * into g from private.call_guard where name = 'mirror-logos';
  if found and g.req_id is not null and g.started > now() - interval '120 seconds'
     and not exists (select 1 from net._http_response r where r.id = g.req_id) then
    return 'skipped: previous call still running';
  end if;
  select net.http_get(url := 'https://lbkpdepqymfjgmoouafv.supabase.co/functions/v1/mirror-logos', timeout_milliseconds := 110000) into rid;
  insert into private.call_guard (name, req_id, started) values ('mirror-logos', rid, now())
  on conflict (name) do update set req_id = excluded.req_id, started = excluded.started;
  return 'queued ' || rid;
end $$;
