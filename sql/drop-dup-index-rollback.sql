create index concurrently if not exists price_points_coin_ts on public.price_points using btree (coin_id, ts);
