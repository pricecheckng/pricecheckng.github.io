-- one-time correction of two coins that were stuck on another token's price (FunFair/FUNToken and SWARM ENGINE),
-- then retire the old 7-exchange price job and refresh prices every 10 minutes from the 44-exchange feed
do $$
declare ngn numeric;
begin
  perform set_config('pc.own', '1', true);
  select per_usd into ngn from public.fx_rates where upper(currency) = 'NGN' limit 1;
  update public.coins set price_usd = 0.002338, price_ngn = case when ngn > 0 then 0.002338 * ngn else price_ngn end,
    market_cap_usd = case when circulating_supply > 0 then 0.002338 * circulating_supply else market_cap_usd end, last_updated = now()
  where id = 'funfair';
  update public.coins set price_usd = 0.026389, price_ngn = case when ngn > 0 then 0.026389 * ngn else price_ngn end,
    market_cap_usd = case when circulating_supply > 0 then 0.026389 * circulating_supply else market_cap_usd end, last_updated = now()
  where id = 'swarm-engine';
  delete from private.own_stats where id in ('funfair', 'swarm-engine');
  delete from private.own_markets where coin_id in ('funfair', 'swarm-engine');
end $$;
select cron.alter_job((select jobid from cron.job where jobname = 'sync-exchanges'), active := false);
select cron.alter_job((select jobid from cron.job where jobname = 'sync-own'), schedule := '*/10 * * * *');
