-- These two scratch tables are rebuilt by the collector every few minutes, so they do not need the write-ahead log.
-- Same treatment as own_markets / own_stats (see unlogged-live-tables.sql). Cuts a large share of the log written.
alter table private.feed_markets_test set unlogged;
alter table private.own_stats_test set unlogged;
select c.relname, c.relpersistence from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private' and c.relname in ('feed_markets_test','own_stats_test','own_markets','own_stats');
