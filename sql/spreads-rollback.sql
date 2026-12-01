select cron.alter_job((select jobid from cron.job where jobname='sync-spreads'), command := 'select private.sync_spreads()');
