update cron.job set command = 'select private.call_sparks()' where jobname = 'sync-sparklines-binance';
