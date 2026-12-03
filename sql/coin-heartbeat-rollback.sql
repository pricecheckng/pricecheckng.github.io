do $$
declare d text; d2 text;
  a2 text := 'c.own_stats_at < now() - interval ''60 minutes''';
  b1 text := 'and (c.price_usd is distinct from o.price_med or c.last_updated is null or c.last_updated < now() - interval ''20 minutes'')';
  b2 text := 'and (c.last_updated is null or c.last_updated < now() - interval ''60 minutes'' or (c.price_usd is distinct from o.price_med and (coalesce(c.market_cap_rank, 99999) <= 300 or coalesce(c.price_usd, 0) <= 0 or abs(o.price_med / c.price_usd - 1) >= 0.001)))';
begin
  d := pg_get_functiondef('private.sync_own_apply(boolean)'::regprocedure);
  d2 := replace(replace(d, a2, 'c.own_stats_at < now() - interval ''20 minutes'''), b2, b1);
  execute d2;
end $$;
