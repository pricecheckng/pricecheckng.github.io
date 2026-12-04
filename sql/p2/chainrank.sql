-- SECOND PROJECT: hourly cache of the chain ranking (DefiLlama). Rollback: sql/p2/chainrank-rollback.sql
create table if not exists private.chain_rank (id int primary key, rows jsonb not null, updated_at timestamptz not null default now());

create or replace function private.chain_rank_refresh() returns text language plpgsql security definer set search_path = 'public','extensions','private' as $$
declare r extensions.http_response; chains jsonb; c jsonb; d jsonb; out jsonb := '[]'::jsonb; nm text; n int := 0; ok int := 0;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '10');
  r := extensions.http_get('https://api.llama.fi/v2/chains');
  if r.status <> 200 then return 'chains http ' || r.status; end if;
  select coalesce(jsonb_agg(x order by (x->>'tvl')::numeric desc), '[]'::jsonb) into chains
  from (select x from jsonb_array_elements(r.content::jsonb) x where coalesce((x->>'tvl')::numeric, 0) > 0 order by (x->>'tvl')::numeric desc limit 100) t;
  for c in select * from jsonb_array_elements(chains) loop
    nm := c->>'name'; n := n + 1; d := null;
    begin
      r := extensions.http_get('https://api.llama.fi/overview/dexs/' || replace(nm, ' ', '%20') || '?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true');
      if r.status = 200 then d := r.content::jsonb; ok := ok + 1; end if;
    exception when others then d := null; end;
    out := out || jsonb_build_array(jsonb_build_object('n', nm, 's', c->>'tokenSymbol', 'tvl', (c->>'tvl')::numeric,
      'v24', (d->>'total24h')::numeric, 'v7', (d->>'total7d')::numeric, 'c7', (d->>'change_7dover7d')::numeric));
  end loop;
  if n < 30 then return 'only ' || n || ' chains'; end if;
  insert into private.chain_rank (id, rows, updated_at) values (1, out, now()) on conflict (id) do update set rows = excluded.rows, updated_at = now();
  return 'ok chains=' || n || ' with_dex=' || ok;
end $$;
revoke all on function private.chain_rank_refresh() from public, anon, authenticated;

create or replace function public.chain_rank_get() returns jsonb language sql stable security definer set search_path = 'private' as $$
  select jsonb_build_object('at', updated_at, 'rows', rows) from private.chain_rank where id = 1 $$;
revoke all on function public.chain_rank_get() from public;
grant execute on function public.chain_rank_get() to anon, authenticated, service_role;

select cron.unschedule(jobname) from cron.job where jobname = 'chain-rank-refresh';
select cron.schedule('chain-rank-refresh', '20 * * * *', 'select private.chain_rank_refresh()');
