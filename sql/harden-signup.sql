-- 1) Site-wide daily caps for Pro and Deep AI modes (Quick already had one).
drop function if exists public.pcn_chat_take_pro(uuid, integer);
drop function if exists public.pcn_chat_take_deep(uuid, integer);
create or replace function public.pcn_chat_take_pro(uid uuid, lim integer, total_lim integer default 200)
returns text language plpgsql security definer set search_path to 'public' as $f$
declare d date := (now() at time zone 'utc')::date; c int; tot int;
begin
  select coalesce(sum(n),0) into tot from pcn_chat_pro where day = d;
  if tot >= total_lim then return 'busy'; end if;
  insert into pcn_chat_pro(user_id, day, n) values (uid, d, 0) on conflict do nothing;
  update pcn_chat_pro set n = n + 1 where user_id = uid and day = d and n < lim returning n into c;
  if c is null then return 'limit'; end if;
  return 'ok:' || (lim - c);
end $f$;
create or replace function public.pcn_chat_take_deep(uid uuid, lim integer, total_lim integer default 100)
returns text language plpgsql security definer set search_path to 'public' as $f$
declare d date := (now() at time zone 'utc')::date; c int; tot int;
begin
  select coalesce(sum(n),0) into tot from pcn_chat_deep where day = d;
  if tot >= total_lim then return 'busy'; end if;
  insert into pcn_chat_deep(user_id, day, n) values (uid, d, 0) on conflict do nothing;
  update pcn_chat_deep set n = n + 1 where user_id = uid and day = d and n < lim returning n into c;
  if c is null then return 'limit'; end if;
  return 'ok:' || (lim - c);
end $f$;
revoke all on function public.pcn_chat_take_pro(uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.pcn_chat_take_deep(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.pcn_chat_take_pro(uuid, integer, integer) to service_role;
grant execute on function public.pcn_chat_take_deep(uuid, integer, integer) to service_role;

-- 2) Sign-up guard: no throwaway inboxes, and one Gmail inbox = one account (dots and +tags are ignored).
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'auth' as $f$
declare em text := lower(coalesce(event->'user'->>'email','')); dom text; loc text; base text;
  bad text[] := array['mailinator.com','guerrillamail.com','guerrillamail.net','guerrillamail.org','guerrillamail.biz','guerrillamail.de','guerrillamailblock.com','grr.la','sharklasers.com','spam4.me','10minutemail.com','10minutemail.net','10minutemail.co.uk','20minutemail.com','tempmail.com','temp-mail.org','temp-mail.io','tempmail.net','tempmail.dev','tempmailo.com','tempail.com','tempr.email','tmpmail.org','tmpmail.net','trashmail.com','trashmail.net','trashmail.de','trash-mail.com','yopmail.com','yopmail.net','yopmail.fr','getnada.com','nada.email','dispostable.com','maildrop.cc','throwawaymail.com','fakeinbox.com','fakemail.net','emailfake.com','mohmal.com','emailondeck.com','mintemail.com','mytemp.email','moakt.com','burnermail.io','discard.email','discardmail.com','spamgourmet.com','inboxkitten.com','minuteinbox.com','mailnesia.com','1secmail.com','1secmail.org','1secmail.net','mailcatch.com','trbvm.com','mailsac.com','mail.tm','mailtemp.net','tempinbox.com','dropmail.me','emltmp.com','fexpost.com','harakirimail.com','jetable.org','mailforspam.com','mvrht.net','nospam.ze.tr','owlymail.com','spambox.us','tafmail.com','zetmail.com','cuvox.de','dayrep.com','einrot.com','fleckens.hu','gustr.com','jourrapide.com','rhyta.com','superrito.com','teleworm.us','armyspy.com','byom.de','cool.fr.nf','deadaddress.com','dodgit.com','e4ward.com','getairmail.com','gishpuppy.com','incognitomail.com','instantemailaddress.com','kasmail.com','lroid.com','mailexpire.com','mailinater.com','mailmoat.com','mailnull.com','mailzilla.com','meltmail.com','mt2015.com','mytrashmail.com','no-spam.ws','objectmail.com','rcpt.at','safetymail.info','sneakemail.com','sogetthis.com','spamavert.com','spamfree24.org','spamhole.com','supermailer.jp','tempemail.net','tempomail.fr','thankyou2010.com','trashymail.com','wegwerfmail.de','wegwerfmail.net','yepmail.net','ymail.pw','zoemail.net'];
begin
  if em = '' or position('@' in em) = 0 then return '{}'::jsonb; end if;
  loc := split_part(em, '@', 1); dom := split_part(em, '@', 2);
  if dom = any(bad) or dom like '%.tempmail.%' or dom like '%mailinator%' then
    return jsonb_build_object('error', jsonb_build_object('message', 'Please sign in with a permanent email address such as Gmail, Yahoo or Outlook.', 'http_code', 400));
  end if;
  if dom in ('gmail.com','googlemail.com') then
    base := replace(split_part(loc, '+', 1), '.', '');
    if exists (select 1 from auth.users u where lower(split_part(u.email,'@',2)) in ('gmail.com','googlemail.com') and replace(split_part(lower(split_part(u.email,'@',1)), '+', 1), '.', '') = base) then
      return jsonb_build_object('error', jsonb_build_object('message', 'This Gmail address already has an account. Please sign in with the address you first used.', 'http_code', 400));
    end if;
  end if;
  return '{}'::jsonb;
end $f$;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_before_user_created(jsonb) from authenticated, anon, public;
