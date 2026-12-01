select cron.alter_job((select jobid from cron.job where jobname = 'sync-exchanges'), active := true);
select cron.alter_job((select jobid from cron.job where jobname = 'sync-own'), schedule := '*/30 * * * *');
