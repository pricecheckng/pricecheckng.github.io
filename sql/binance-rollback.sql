select cron.alter_job((select jobid from cron.job where jobname = 'sync-binance'), command := 'select private.sync_binance();');
