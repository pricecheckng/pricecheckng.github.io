select cron.unschedule(jobname) from cron.job where jobname in ('oi-refresh', 'alt-refresh');
drop function if exists public.extras_get();
drop function if exists private.oi_refresh();
drop function if exists private.alt_refresh();
drop table if exists private.oi_now, private.alt_now, private.alt_hist;
