select cron.schedule('archive-history', '5 0 * * *', 'select private.call_archive();');
