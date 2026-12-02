select cron.alter_job((select jobid from cron.job where jobname = 'sync-dex'), command := 'select private.call_dex();');
