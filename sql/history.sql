-- Long history we keep for good (about 50 MB over 2 years). Raw 4-hour points are still trimmed at 14 days.
-- One row per coin per day for the top 500 coins, one row per currency per day for the naira/FX rates,
-- and one row per currency/source/side per day for P2P prices.
create table if not exists public.history_coins_daily (
  coin_id text not null, day date not null,
  price_usd numeric, price_ngn numeric, market_cap_usd numeric, volume_24h_usd numeric, rank int,
  primary key (coin_id, day)
);
create table if not exists public.history_fx_daily (
  currency text not null, day date not null, per_usd numeric,
  primary key (currency, day)
);
create table if not exists public.history_p2p_daily (
  currency text not null, source text not null, side text not null, day date not null,
  typical numeric, samples int,
  primary key (currency, source, side, day)
);
alter table public.history_coins_daily enable row level security;
alter table public.history_fx_daily enable row level security;
alter table public.history_p2p_daily enable row level security;
drop policy if exists hist_read on public.history_coins_daily; create policy hist_read on public.history_coins_daily for select using (true);
drop policy if exists hist_read on public.history_fx_daily; create policy hist_read on public.history_fx_daily for select using (true);
drop policy if exists hist_read on public.history_p2p_daily; create policy hist_read on public.history_p2p_daily for select using (true);

create or replace function private.snap_history() returns text language plpgsql security definer set search_path = 'public','private' as $$
declare a int; b int; c int; d date := (now() at time zone 'utc')::date;
begin
  insert into public.history_coins_daily (coin_id, day, price_usd, price_ngn, market_cap_usd, volume_24h_usd, rank)
  select id, d, price_usd, price_ngn, market_cap_usd, volume_24h_usd, market_cap_rank
  from public.coins where market_cap_rank is not null and market_cap_rank <= 500 and price_usd > 0
  on conflict (coin_id, day) do update set price_usd = excluded.price_usd, price_ngn = excluded.price_ngn,
    market_cap_usd = excluded.market_cap_usd, volume_24h_usd = excluded.volume_24h_usd, rank = excluded.rank;
  get diagnostics a = row_count;
  insert into public.history_fx_daily (currency, day, per_usd)
  select currency, d, per_usd from public.fx_rates where per_usd > 0
  on conflict (currency, day) do update set per_usd = excluded.per_usd;
  get diagnostics b = row_count;
  insert into public.history_p2p_daily (currency, source, side, day, typical, samples)
  select currency, source, side, ("at" at time zone 'utc')::date, round(avg(typical), 6), count(*)
  from public.p2p_world_history where "at" >= d - 1 and typical > 0
  group by 1, 2, 3, 4
  on conflict (currency, source, side, day) do update set typical = excluded.typical, samples = excluded.samples;
  get diagnostics c = row_count;
  return 'coins ' || a || ', fx ' || b || ', p2p ' || c;
end $$;

-- P2P: fill from everything the raw table still holds (one time)
insert into public.history_p2p_daily (currency, source, side, day, typical, samples)
select currency, source, side, ("at" at time zone 'utc')::date, round(avg(typical), 6), count(*)
from public.p2p_world_history where typical > 0 group by 1, 2, 3, 4
on conflict (currency, source, side, day) do nothing;

select cron.schedule('snap-history', '55 23 * * *', 'select private.snap_history();');
