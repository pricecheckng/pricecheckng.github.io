-- Fewer coin-row rewrites: the "still fresh" heartbeat is every 60 min (was 20), and a tiny price move (< 0.1%) on a coin outside the top 300
-- is not written until the heartbeat is due. Top-300 coins and any real move still write as before. Nothing else reads the timestamp with a limit under 6 hours.
do $$
declare d text; d2 text;
  a1 text := 'c.own_stats_at < now() - interval ''20 minutes''';
  b1 text := 'and (c.price_usd is distinct from o.price_med or c.last_updated is null or c.last_updated < now() - interval ''20 minutes'')';
  b2 text := 'and (c.last_updated is null or c.last_updated < now() - interval ''60 minutes'' or (c.price_usd is distinct from o.price_med and (coalesce(c.market_cap_rank, 99999) <= 300 or coalesce(c.price_usd, 0) <= 0 or abs(o.price_med / c.price_usd - 1) >= 0.001)))';
begin
  d := pg_get_functiondef('private.sync_own_apply(boolean)'::regprocedure);
  if position(a1 in d) = 0 or position(b1 in d) = 0 then raise exception 'live function differs from expected, nothing changed'; end if;
  d2 := replace(replace(d, a1, 'c.own_stats_at < now() - interval ''60 minutes'''), b1, b2);
  execute d2;
end $$;
select position('60 minutes' in pg_get_functiondef('private.sync_own_apply(boolean)'::regprocedure)) > 0 as applied;
