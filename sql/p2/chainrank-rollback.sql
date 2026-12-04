select cron.unschedule(jobname) from cron.job where jobname = 'chain-rank-refresh';
drop function if exists public.chain_rank_get();
drop function if exists private.chain_rank_refresh();
drop table if exists private.chain_rank;
