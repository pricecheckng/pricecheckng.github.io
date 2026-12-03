-- MAIN: receives finished prices and exchange rows from the second project. Same key check as shadow_ref_export.
-- p_apply=false is a dry run: it does all the work, counts it, then rolls everything back.
-- Rollback: sql/handover-main-rollback.sql
create or replace function public.prices_import(p_key text, p_coins jsonb, p_markets jsonb, p_fill_ids jsonb, p_apply boolean default false)
returns jsonb language plpgsql security definer set search_path = 'public','private','vault' as $$
declare k text; ngn numeric; bg jsonb; oc int := 0; og1 int := 0; og5 int := 0; u1 int := 0; u2 int := 0; u3 int := 0; um int := 0; nc int; nm int; gap int := 0; rk text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'api_snapshot_key';
  if k is null or p_key is distinct from k then raise exception 'forbidden' using errcode = '42501'; end if;
  select per_usd into ngn from public.fx_rates where upper(currency) = 'NGN' limit 1;
  create temp table if not exists tmp_ic (kind text, id text, price numeric, vol numeric, mcap numeric, chg numeric) on commit drop;
  truncate tmp_ic;
  insert into tmp_ic select x->>0, x->>1, nullif(x->>2,'')::numeric, nullif(x->>3,'')::numeric, nullif(x->>4,'')::numeric, nullif(x->>5,'')::numeric
    from jsonb_array_elements(coalesce(p_coins, '[]'::jsonb)) x;
  select count(*) into nc from tmp_ic;
  create temp table if not exists tmp_im (coin_id text, ex text, price numeric, vol numeric) on commit drop;
  truncate tmp_im;
  insert into tmp_im select x->>0, x->>1, nullif(x->>2,'')::numeric, nullif(x->>3,'')::numeric
    from jsonb_array_elements(coalesce(p_markets, '[]'::jsonb)) x;
  select count(*) into nm from tmp_im;
  select count(*) into gap from tmp_ic t join public.coins c on c.id = t.id where c.price_usd > 0 and t.price > 0 and abs(t.price / c.price_usd - 1) > 0.02;
  select count(*), count(*) filter (where abs(t.price / o.price_med - 1) > 0.01), count(*) filter (where abs(t.price / o.price_med - 1) > 0.05)
    into oc, og1, og5 from tmp_ic t join private.own_stats o on o.id = t.id where t.kind = 'o' and o.price_med > 0 and t.price > 0 and o.updated_at > now() - interval '30 minutes';
  select coalesce(jsonb_agg(jsonb_build_array(t.id, t.kind, t.price, c.price_usd, round(t.vol), c.market_cap_rank, to_char(c.last_updated, 'HH24:MI')) order by abs(t.price / c.price_usd - 1) desc), '[]'::jsonb) into bg
    from (select * from tmp_ic) t join public.coins c on c.id = t.id
    where c.price_usd > 0 and t.price > 0 and abs(t.price / c.price_usd - 1) > 0.05;
  bg := (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select x from jsonb_array_elements(bg) x limit 12) q);
  begin
    perform set_config('pc.own', '1', true);
    -- coins priced from exchange data (same trimming rules as sync_own_apply)
    update public.coins c set volume_24h_usd = t.vol, market_cap_usd = coalesce(t.mcap, c.market_cap_usd), own_stats_at = now()
    from tmp_ic t where t.kind = 'o' and t.id = c.id
    and (c.own_stats_at is null or c.own_stats_at < now() - interval '60 minutes' or abs(coalesce(c.volume_24h_usd, 0) - coalesce(t.vol, 0)) > 0.1 * greatest(coalesce(t.vol, 0), 1));
    get diagnostics u1 = row_count;
    update public.coins c set price_usd = t.price, price_ngn = case when ngn > 0 then t.price * ngn else c.price_ngn end, last_updated = now()
    from tmp_ic t where t.kind = 'o' and t.id = c.id and t.price > 0
    and (c.last_updated is null or c.last_updated < now() - interval '10 minutes')
    and (c.last_updated is null or c.last_updated < now() - interval '60 minutes' or (c.price_usd is distinct from t.price and (coalesce(c.market_cap_rank, 99999) <= 300 or coalesce(c.price_usd, 0) <= 0 or abs(t.price / c.price_usd - 1) >= 0.001)));
    get diagnostics u3 = row_count;
    -- coins filled from Live Coin Watch
    update public.coins c set price_usd = t.price, price_ngn = case when ngn > 0 then t.price * ngn else c.price_ngn end,
      change_24h_pct = coalesce(t.chg, c.change_24h_pct), volume_24h_usd = coalesce(t.vol, c.volume_24h_usd),
      market_cap_usd = coalesce(t.mcap, c.market_cap_usd), last_updated = now(), own_stats_at = now()
    from tmp_ic t where t.kind = 'l' and t.id = c.id and t.price > 0;
    get diagnostics u2 = row_count;
    -- exchange rows shown per coin
    insert into private.own_markets (coin_id, exchange, price_usd, volume_usd, updated_at)
    select m.coin_id, m.ex, m.price, m.vol, now() from tmp_im m join public.coins c on c.id = m.coin_id
    on conflict (coin_id, exchange) do update set price_usd = excluded.price_usd, volume_usd = excluded.volume_usd, updated_at = excluded.updated_at;
    get diagnostics um = row_count;
    if p_apply then
      delete from private.own_markets where updated_at < now() - interval '2 days';
      truncate private.own_fill;
      insert into private.own_fill (id, symbol, price, volume_usd, mcap, chg, price_now, mcap_now)
      select c.id, upper(c.symbol), c.price_usd, c.volume_24h_usd, c.market_cap_usd, c.change_24h_pct, c.price_usd, c.market_cap_usd
      from public.coins c where c.id in (select jsonb_array_elements_text(coalesce(p_fill_ids, '[]'::jsonb)));
      if u1 + u2 + u3 > 0 then rk := private.recalc_ranks(); end if;
    else
      raise exception 'dry run' using errcode = 'P0099';
    end if;
  exception when sqlstate 'P0099' then null;
  end;
  return jsonb_build_object('apply', p_apply, 'coins_sent', nc, 'markets_sent', nm, 'gap_over_2pct', gap, 'big_gaps', bg, 'big_gap_count', (select count(*) from tmp_ic t join public.coins c on c.id = t.id where c.price_usd > 0 and t.price > 0 and abs(t.price / c.price_usd - 1) > 0.05), 'own_compared', oc, 'own_gap_over_1pct', og1, 'own_gap_over_5pct', og5,
    'vol_updated', u1, 'price_updated', u3, 'lcw_updated', u2, 'market_rows', um, 'ranks', rk);
end $$;
