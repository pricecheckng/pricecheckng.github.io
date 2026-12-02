-- tag-news: stories that matched no coin were re-checked on every run (1,400 of 1,960 stories, ~30 s each time).
-- Now only stories fetched in the last 3 hours are re-checked; p_all=true still re-checks everything.
CREATE OR REPLACE FUNCTION private.tag_news(p_all boolean DEFAULT false)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'private'
AS $function$
declare n_done int;
begin
  with top as (
      select id, name, symbol from public.coins
          where market_cap_rank is not null and market_cap_rank <= 300 and kind is distinct from 'tokenized'
            ), tagged as (
                select s.url, coalesce((
                      select array_agg(distinct c.id) from top c
                            where (length(c.name) >= 4
                                         and lower(c.name) <> all (array['core','flow','gas','near','mask','band','stacks','mina','story','terra','dai','sky','gala','pepe cash'])
                                                      and (s.title || ' ' || coalesce(s.summary, '')) ~* ('\m' || regexp_replace(c.name, '([^[:alnum:] ])', '\\\1', 'g') || '\M'))
                                                               or (length(c.symbol) >= 3
                                                                            and upper(c.symbol) <> all (array['NEAR','ONE','GAS','CORE','FLOW','SKY','MASK','BAND','AI','OP','ETC','ALL','NOW','YOU','CAN','THE'])
                                                                                         and (s.title || ' ' || coalesce(s.summary, '')) ~ ('\m' || regexp_replace(upper(c.symbol), '([^[:alnum:]])', '\\\1', 'g') || '\M'))
                                                                                                  or (s.title || ' ' || coalesce(s.summary, '')) ~* ('\$' || regexp_replace(c.symbol, '([^[:alnum:]])', '\\\1', 'g') || '\M')
                                                                                                      ), '{}'::text[]) as ids
                                                                                                          from public.news s
                                                                                                              where p_all or s.coin_ids is null or (s.coin_ids = '{}' and s.fetched_at > now() - interval '3 hours')
                                                                                                                )
                                                                                                                  update public.news n set coin_ids = t.ids from tagged t where n.url = t.url and n.coin_ids is distinct from t.ids;
                                                                                                                    get diagnostics n_done = row_count;
                                                                                                                      return 'tagged ' || n_done || ' stories';
                                                                                                                      end $function$
;
