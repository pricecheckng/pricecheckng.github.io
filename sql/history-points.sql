-- Chart points (every 4 hours) of tokenized assets: no exchange keeps their history, so we keep it, in Turso.
-- Supabase keeps the last 30 days; older points are deleted only after they are safely copied to Turso.
create table if not exists private.archive_state (name text primary key, through timestamptz);

create or replace function public.history_points_export(p_days int default 3) returns jsonb language sql security definer set search_path = 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_array(p.coin_id, extract(epoch from p.ts)::bigint, p.price)), '[]'::jsonb)
  from public.price_points p join public.coins c on c.id = p.coin_id
  where c.kind = 'tokenized' and p.ts >= now() - make_interval(days => p_days)
$$;
create or replace function public.history_points_done(p_through timestamptz) returns void language sql security definer set search_path = 'public','private' as $$
  insert into private.archive_state (name, through) values ('points', p_through)
  on conflict (name) do update set through = greatest(private.archive_state.through, excluded.through)
$$;
revoke all on function public.history_points_export(int), public.history_points_done(timestamptz) from public, anon, authenticated;
grant execute on function public.history_points_export(int), public.history_points_done(timestamptz) to service_role;

create or replace function private.trim_tokenized_points() returns bigint language plpgsql security definer set search_path = 'public','private' as $$
declare lim timestamptz; n bigint;
begin
  select through - interval '1 day' into lim from private.archive_state where name = 'points';
  if lim is null then return 0; end if;
  delete from public.price_points p using public.coins c
  where c.id = p.coin_id and c.kind = 'tokenized' and p.ts < least(now() - interval '30 days', lim);
  get diagnostics n = row_count;
  return n;
end $$;
