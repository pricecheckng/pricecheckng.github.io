-- price_points_coin_ts is identical to the unique primary key (coin_id, ts); drop the duplicate
drop index concurrently if exists public.price_points_coin_ts;
