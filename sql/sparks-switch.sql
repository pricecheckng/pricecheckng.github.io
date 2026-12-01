select cron.alter_job((select jobid from cron.job where jobname='sync-sparklines-binance'), command := 'select private.call_sparks()');
