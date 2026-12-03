-- Main project: lets the second project copy the coin list it needs for the shadow run. Same key check as api_snapshot.
create or replace function public.shadow_ref_export(p_key text) returns jsonb language plpgsql security definer set search_path = 'public','extensions','vault' as $$
declare k text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'api_snapshot_key';
  if k is null or p_key is distinct from k then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'coins', coalesce((select jsonb_agg(jsonb_build_array(id, symbol, market_cap_rank, price_usd, circulating_supply, market_cap_usd, volume_24h_usd))
                       from public.coins where price_usd > 0 and symbol is not null), '[]'::jsonb),
    'fx', public.feed_fx(),
    'exchanges', coalesce((select jsonb_agg(jsonb_build_object('exchange', exchange, 'enabled', enabled, 'every_min', every_min))
                           from private.feed_exchanges where exchange <> 'lcw'), '[]'::jsonb));
end $$;
