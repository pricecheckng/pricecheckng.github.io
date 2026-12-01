update cron.job set command = 'select private.sync_sparklines_binance()' where jobname = 'sync-sparklines-binance';
