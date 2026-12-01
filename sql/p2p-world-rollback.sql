select cron.alter_job((select jobid from cron.job where jobname='sync-p2p-world'), command := 'select private.sync_p2p_world()');
