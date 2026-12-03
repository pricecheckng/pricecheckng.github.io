select cron.unschedule(jobname) from cron.job where jobname = 'handover-push';
drop function if exists private.push_main(boolean);
