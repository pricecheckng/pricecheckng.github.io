select cron.unschedule('shadow-pull-ref');
select cron.unschedule('shadow-collect');
select cron.unschedule('shadow-own-stats');
drop function if exists private.pull_ref(), private.call_collect(), private.sync_own_stats();
drop function if exists public.feed_due(int), public.feed_apply(jsonb), public.feed_fx(), public.fast_alert_auth(text), public.feed_rollup_test();
drop table if exists private.coins_ref, private.ref_fx, private.feed_markets_test, private.own_markets, private.own_stats, private.call_guard;
-- private.feed_exchanges and the vault secret 'cron_secret' are left in place on purpose (harmless)
