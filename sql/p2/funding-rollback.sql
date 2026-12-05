select cron.unschedule(jobname) from cron.job where jobname = 'funding-refresh';
drop function if exists public.funding_get();
drop function if exists private.funding_refresh();
drop table if exists private.funding_hist;
drop table if exists private.funding_now;
