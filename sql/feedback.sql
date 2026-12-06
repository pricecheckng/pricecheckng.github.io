create table if not exists public.feedback (
  id bigserial primary key,
  user_id uuid not null,
  score smallint not null check (score between 0 and 10),
  message text check (message is null or char_length(message) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists feedback_user_ix on public.feedback (user_id, created_at desc);
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
create or replace function public.submit_feedback(p_score int, p_msg text default null)
returns text language plpgsql security definer set search_path = public as $f$
declare uid uuid := auth.uid();
begin
  if uid is null then return 'signin'; end if;
  if p_score is null or p_score < 0 or p_score > 10 then return 'bad_score'; end if;
  if exists (select 1 from public.feedback where user_id = uid and created_at > now() - interval '24 hours') then return 'too_soon'; end if;
  insert into public.feedback (user_id, score, message) values (uid, p_score, nullif(left(trim(coalesce(p_msg,'')), 1000), ''));
  return 'ok';
end $f$;
revoke all on function public.submit_feedback(int, text) from public, anon;
grant execute on function public.submit_feedback(int, text) to authenticated;
