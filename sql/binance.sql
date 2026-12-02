-- Binance prices without the database downloading anything: the Edge Function pcn-binance sends the USDT tickers, this saves them.
-- Same rules as the old private.sync_binance(): top-ranked coin per symbol, price must be within 0.8x-1.25x of the current price.
create or replace function public.feed_binance_apply(p jsonb) returns integer
language plpgsql security definer set search_path = 'public','private','extensions' as $$
declare ngn numeric; n int := 0;
begin
  select per_usd into ngn from public.fx_rates where currency = 'NGN';
  if ngn is null or ngn <= 0 then
    select price_ngn / nullif(price_usd, 0) into ngn from public.coins where id = 'tether';
  end if;
  with b as (
    select e->>0 as sym, (e->>1)::numeric as px, (e->>2)::numeric as op from jsonb_array_elements(p) e
  ), c as (
    select distinct on (upper(symbol)) id, upper(symbol) as s, price_usd
    from public.coins order by upper(symbol), market_cap_rank nulls last
  )
  update public.coins k
     set price_usd = b.px,
         price_ngn = case when ngn > 0 then b.px * ngn else k.price_ngn end,
         change_24h_pct = case when b.op > 0 then round((b.px / b.op - 1) * 100, 2) else k.change_24h_pct end,
         last_updated = now()
    from c join b on b.sym = c.s || 'USDT'
   where k.id = c.id and b.px > 0
     and (c.price_usd is null or c.price_usd = 0 or b.px / c.price_usd between 0.8 and 1.25);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.feed_binance_apply(jsonb) from public, anon, authenticated;
grant execute on function public.feed_binance_apply(jsonb) to service_role;

create or replace function private.call_binance() returns text language plpgsql security definer set search_path = 'public','private','extensions','vault' as $$
declare s text; g record; rid bigint;
begin
  select * into g from private.call_guard where name = 'binance';
  if found and g.req_id is not null and g.started > now() - interval '60 seconds'
     and not exists (select 1 from net._http_response r where r.id = g.req_id) then
    return 'skipped: previous call still running';
  end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'push_cron_secret';
  select net.http_post(url := 'https://lbkpdepqymfjgmoouafv.supabase.co/functions/v1/pcn-binance',
    headers := jsonb_build_object('x-cron-secret', s, 'content-type', 'application/json'), body := '{}'::jsonb, timeout_milliseconds := 30000) into rid;
  insert into private.call_guard (name, req_id, started) values ('binance', rid, now())
  on conflict (name) do update set req_id = excluded.req_id, started = excluded.started;
  return 'queued ' || rid;
end $$;
