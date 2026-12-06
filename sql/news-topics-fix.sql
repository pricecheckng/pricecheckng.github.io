-- Fix: stories were saved without topics (all 1910 rows had topics = '{}'), so every topic chip except "All news" was empty,
-- duplicates were not removed and non-crypto headlines got through. A BEFORE INSERT trigger now tags, de-duplicates and filters
-- every new story, whatever function inserts it. The big sync_news function is NOT touched.
-- Rollback: sql/news-topics-fix-rollback.sql
create index if not exists news_title_key_ix on public.news (title_key);

create or replace function private.news_before_ins() returns trigger
language plpgsql set search_path = 'public', 'private' as $f$
begin
  if cardinality(coalesce(new.topics, '{}')) = 0 then new.topics := private.news_topics(new.title, new.summary); end if;
  if cardinality(coalesce(new.coin_ids, '{}')) = 0 then new.coin_ids := coalesce(private.news_coins(new.title), '{}'); end if;
  if new.title_key is null then new.title_key := private.news_key(new.title); end if;
  if cardinality(new.topics) = 0 and cardinality(new.coin_ids) = 0 then return null; end if;   -- not crypto news
  if exists (select 1 from public.news where title_key = new.title_key) then return null; end if; -- same headline already saved
  return new;
end $f$;

drop trigger if exists news_before_ins on public.news;
create trigger news_before_ins before insert on public.news for each row execute function private.news_before_ins();

-- backfill the stories already saved: first remove duplicate headlines (a unique index on title_key exists), then tag the rest
delete from public.news a using public.news b where private.news_key(a.title) = private.news_key(b.title) and a.id > b.id;
update public.news set
  topics = private.news_topics(title, summary),
  coin_ids = case when cardinality(coalesce(coin_ids, '{}')) > 0 then coin_ids else coalesce(private.news_coins(title), '{}') end,
  title_key = private.news_key(title);
delete from public.news where cardinality(topics) = 0 and cardinality(coin_ids) = 0;
