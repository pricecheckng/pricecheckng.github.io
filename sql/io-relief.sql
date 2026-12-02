-- Disk IO relief: (1) fast-alerts is triggered once a minute (the function now runs 55 s, so there are no gaps and no skipped triggers),
-- (2) the every-5-minutes jobs no longer all start in the same minute.
do $$
declare r record;
begin
  for r in select * from (values
    ('fast-alerts','* * * * *'),
    ('check-portfolio-alerts','2-59/5 * * * *'),
    ('sync-p2p-extra','2-59/5 * * * *'),
    ('sync-p2p-world','2-59/5 * * * *'),
    ('check-percent-alerts','3-59/5 * * * *'),
    ('sync-eth','3-59/5 * * * *'),
    ('check-token-alerts','4-59/5 * * * *'),
    ('sync-network','4-59/5 * * * *')
  ) as t(n,s) loop
    if exists (select 1 from cron.job where jobname = r.n) then
      perform cron.alter_job((select jobid from cron.job where jobname = r.n), schedule := r.s);
    end if;
  end loop;
end $$;
select jobname, schedule from cron.job where jobname in ('fast-alerts','check-portfolio-alerts','sync-p2p-extra','sync-p2p-world','check-percent-alerts','sync-eth','check-token-alerts','sync-network','sync-own','sync-p2p') order by jobname;
