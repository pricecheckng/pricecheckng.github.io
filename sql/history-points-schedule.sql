select cron.schedule('trim-tokenized-points', '10 4 * * *', 'select private.trim_tokenized_points();');
