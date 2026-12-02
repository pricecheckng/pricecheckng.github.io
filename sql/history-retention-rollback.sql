select cron.unschedule('trim-history');
drop function if exists private.trim_history();
