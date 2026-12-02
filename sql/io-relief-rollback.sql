do $$
declare r record;
begin
  for r in select * from (values
    ('fast-alerts','10 seconds'),
    ('check-portfolio-alerts','*/5 * * * *'),
    ('sync-p2p-extra','*/5 * * * *'),
    ('sync-p2p-world','*/5 * * * *'),
    ('check-percent-alerts','*/5 * * * *'),
    ('sync-eth','*/5 * * * *'),
    ('check-token-alerts','*/5 * * * *'),
    ('sync-network','*/5 * * * *')
  ) as t(n,s) loop
    if exists (select 1 from cron.job where jobname = r.n) then
      perform cron.alter_job((select jobid from cron.job where jobname = r.n), schedule := r.s);
    end if;
  end loop;
end $$;
