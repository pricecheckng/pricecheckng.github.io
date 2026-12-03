select cron.schedule('shadow-pull-ref', '*/30 * * * *', 'select private.pull_ref()');
select cron.schedule('shadow-collect', '*/3 * * * *', 'select private.call_collect()');
select cron.schedule('shadow-own-stats', '1-59/5 * * * *', 'select private.sync_own_stats()');
select jobname, schedule from cron.job order by 1;
