-- Store the big, rarely-changing coin columns out of line, so a price update no longer copies them.
-- name and image_url stay inline (the market list reads them on every row). Instant, no table rewrite.
set lock_timeout = '5s';
alter table public.coins set (toast_tuple_target = 128);
alter table public.coins alter column name set storage main;
alter table public.coins alter column image_url set storage main;
select a.attname col, case a.attstorage when 'p' then 'plain' when 'e' then 'external' when 'm' then 'main' when 'x' then 'extended' end storage
from pg_attribute a where a.attrelid='public.coins'::regclass and a.attname in ('name','image_url','sparkline','platforms','networks','image_src')
union all select 'reloptions', array_to_string(reloptions, ',') from pg_class where oid='public.coins'::regclass;
