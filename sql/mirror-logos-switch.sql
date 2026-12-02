select cron.alter_job((select jobid from cron.job where jobname = 'mirror-logos'), command := 'select private.call_mirror_logos();');
