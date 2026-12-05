select cron.unschedule(jobname) from cron.job where jobname = 'news-mentions';
drop function if exists public.news_mentions_get();
drop function if exists private.news_mentions_refresh();
drop table if exists private.news_mentions;
