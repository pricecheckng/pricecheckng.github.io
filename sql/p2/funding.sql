-- SECOND PROJECT: hourly Binance funding-rate snapshot + 35 days of market-average history. Rollback: sql/p2/funding-rollback.sql
create table if not exists private.funding_now (id int primary key, rows jsonb not null, updated_at timestamptz not null default now());
create table if not exists private.funding_hist (at timestamptz primary key, avg numeric, btc numeric, eth numeric, pos int, neg int);

create or replace function private.funding_refresh() returns text language plpgsql security definer set search_path = 'public','extensions','private' as $$
declare resp extensions.http_response; prem jsonb; tick jsonb; fi jsonb; out jsonb; n int; a numeric; b numeric; e numeric; pc int; nc int;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '15');
  resp := extensions.http_get('https://fapi.binance.com/fapi/v1/premiumIndex'); if resp.status <> 200 then return 'premium http ' || resp.status; end if; prem := resp.content::jsonb;
  resp := extensions.http_get('https://fapi.binance.com/fapi/v1/ticker/24hr'); if resp.status <> 200 then return 'ticker http ' || resp.status; end if; tick := resp.content::jsonb;
  begin resp := extensions.http_get('https://fapi.binance.com/fapi/v1/fundingInfo'); fi := case when resp.status = 200 then resp.content::jsonb else '[]'::jsonb end; exception when others then fi := '[]'::jsonb; end;
  create temp table if not exists tmp_fund (s text, r numeric, m numeric, t bigint, i int, v numeric) on commit drop;
  truncate tmp_fund;
  insert into tmp_fund
  select left(p->>'symbol', length(p->>'symbol') - 4), (p->>'lastFundingRate')::numeric, (p->>'markPrice')::numeric, (p->>'nextFundingTime')::bigint,
         coalesce((select (f->>'fundingIntervalHours')::int from jsonb_array_elements(fi) f where f->>'symbol' = p->>'symbol' limit 1), 8),
         coalesce((select (t->>'quoteVolume')::numeric from jsonb_array_elements(tick) t where t->>'symbol' = p->>'symbol' limit 1), 0)
  from jsonb_array_elements(prem) p
  where p->>'symbol' like '%USDT' and p->>'symbol' !~ '_' and coalesce(p->>'lastFundingRate','') <> '';
  select count(*) into n from tmp_fund; if n < 50 then return 'only ' || n || ' symbols'; end if;
  select jsonb_agg(jsonb_build_object('s', s, 'r', r, 'm', m, 't', t, 'i', i, 'v', round(v)) order by v desc) into out from (select * from tmp_fund order by v desc limit 100) x;
  select avg(r * 8 / i), count(*) filter (where r > 0), count(*) filter (where r < 0) into a, pc, nc from (select * from tmp_fund order by v desc limit 100) y;
  select r * 8 / i into b from tmp_fund where s = 'BTC'; select r * 8 / i into e from tmp_fund where s = 'ETH';
  insert into private.funding_now (id, rows, updated_at) values (1, out, now()) on conflict (id) do update set rows = excluded.rows, updated_at = now();
  insert into private.funding_hist (at, avg, btc, eth, pos, neg) values (date_trunc('hour', now()), a, b, e, pc, nc) on conflict (at) do update set avg = excluded.avg, btc = excluded.btc, eth = excluded.eth, pos = excluded.pos, neg = excluded.neg;
  delete from private.funding_hist where at < now() - interval '35 days';
  return 'ok symbols=' || n;
end $$;
revoke all on function private.funding_refresh() from public, anon, authenticated;

create or replace function public.funding_get() returns jsonb language sql stable security definer set search_path = 'private' as $$
  select jsonb_build_object('at', n.updated_at, 'rows', n.rows,
    'hist', coalesce((select jsonb_agg(jsonb_build_array(extract(epoch from at)::bigint, round(avg, 8), round(btc, 8), round(eth, 8)) order by at) from private.funding_hist), '[]'::jsonb))
  from private.funding_now n where n.id = 1 $$;
revoke all on function public.funding_get() from public;
grant execute on function public.funding_get() to anon, authenticated, service_role;

select cron.unschedule(jobname) from cron.job where jobname = 'funding-refresh';
select cron.schedule('funding-refresh', '35 * * * *', 'select private.funding_refresh()');
