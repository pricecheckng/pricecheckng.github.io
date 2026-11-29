-- Live-feed scratch tables are rebuilt by the sync jobs every 15-30 min, so they do not need the write-ahead log.
-- Cuts most of the database write volume. After an unclean crash they start empty and refill on the next sync.
alter table private.own_markets set unlogged;
alter table private.own_stats set unlogged;
alter table private.dex_fill set unlogged;
alter table private.own_fill set unlogged;
