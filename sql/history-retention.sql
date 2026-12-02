-- Retention: keep a rolling 2 years of daily history in Supabase (older rows are removed every night).
-- Turso is trimmed the same way inside the pcn-archive function.
create or replace function private.trim_history() returns text language plpgsql security definer set search_path = 'public','private' as $$
declare a bigint; b bigint; c bigint;
begin
  delete from public.history_coins_daily where day < current_date - interval '2 years'; get diagnostics a = row_count;
  delete from public.history_fx_daily    where day < current_date - interval '2 years'; get diagnostics b = row_count;
  delete from public.history_p2p_daily   where day < current_date - interval '2 years'; get diagnostics c = row_count;
  return 'trimmed coins ' || a || ', fx ' || b || ', p2p ' || c;
end $$;
revoke all on function private.trim_history() from public, anon, authenticated;
select cron.schedule('trim-history', '20 4 * * *', 'select private.trim_history();');
