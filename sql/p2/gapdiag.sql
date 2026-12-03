with g as (
 select o.id, o.price_med p2, c.price_usd main, o.exchanges ex, o.volume_usd vol, c.market_cap_rank rk,
        abs(o.price_med / c.price_usd - 1) gap
 from private.own_stats o join private.coins_ref c on c.id = o.id where c.price_usd > 0 and o.mcap_own > 0 and o.updated_at > now() - interval '30 minutes')
select 'bucket' k, case when rk <= 300 then 'top300' when rk <= 1000 then '301-1000' else 'rest' end b, count(*) n, count(*) filter (where gap > 0.02) over2,
  count(*) filter (where gap > 0.02 and ex <= 2) over2_few_ex, round(percentile_cont(0.5) within group (order by gap)::numeric * 100, 3) med_gap_pct
from g group by 2
union all
select 'top', id, ex::bigint, round(vol)::bigint, round(gap::numeric*100,1)::bigint, rk::bigint, null from (select * from g order by gap desc limit 8) t
