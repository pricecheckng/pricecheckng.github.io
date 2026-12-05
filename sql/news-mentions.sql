-- MAIN: hourly count of how many news stories mention each coin (uses the coin tags public.news already has). Rollback: sql/news-mentions-rollback.sql
create table if not exists private.news_mentions (id int primary key, rows jsonb not null, updated_at timestamptz not null default now());

create or replace function private.news_mentions_refresh() returns text language plpgsql security definer set search_path = 'public','private' as $$
declare out jsonb;
begin
  select coalesce(jsonb_agg(x order by (x->>'d1')::int desc, (x->>'d7')::int desc), '[]'::jsonb) into out from (
    select jsonb_build_object('id', c.id, 's', upper(c.symbol), 'n', c.name, 'img', c.image_url, 'r', c.market_cap_rank, 'd1', m.d1, 'p1', m.p1, 'd7', m.d7) x
    from (
      select cid, count(*) filter (where published_at >= now() - interval '24 hours') d1,
                  count(*) filter (where published_at >= now() - interval '48 hours' and published_at < now() - interval '24 hours') p1,
                  count(*) d7
      from (select unnest(coin_ids) cid, published_at from public.news where published_at >= now() - interval '7 days') t group by cid
    ) m join public.coins c on c.id = m.cid
    where m.d7 > 0 and lower(c.name) <> all (array['just','sky','story','gas','flow','core','mask','band','open','pump','game','gala','mina','stacks','terra','dai'])
    order by m.d1 desc, m.d7 desc limit 60
  ) q;
  insert into private.news_mentions (id, rows, updated_at) values (1, out, now()) on conflict (id) do update set rows = excluded.rows, updated_at = now();
  return 'ok rows=' || jsonb_array_length(out);
end $$;
revoke all on function private.news_mentions_refresh() from public, anon, authenticated;

create or replace function public.news_mentions_get() returns jsonb language sql stable security definer set search_path = 'private' as $$
  select jsonb_build_object('at', updated_at, 'rows', rows) from private.news_mentions where id = 1 $$;
revoke all on function public.news_mentions_get() from public;
grant execute on function public.news_mentions_get() to anon, authenticated, service_role;

select cron.unschedule(jobname) from cron.job where jobname = 'news-mentions';
select cron.schedule('news-mentions', '12 * * * *', 'select private.news_mentions_refresh()');
