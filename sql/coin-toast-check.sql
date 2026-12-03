select a.attname col, format_type(a.atttypid, a.atttypmod) typ, case a.attstorage when 'p' then 'plain' when 'e' then 'external' when 'm' then 'main' when 'x' then 'extended' end storage
from pg_attribute a where a.attrelid='public.coins'::regclass and a.attnum>0 and not a.attisdropped and a.attname in ('sparkline','platforms','networks','image_src','image_url','name')
union all
select 'reloptions', coalesce(array_to_string(c.reloptions, ','), '(none)'), 'toast table: ' || coalesce(c.reltoastrelid::regclass::text,'none') || ' ' || coalesce(pg_size_pretty(pg_relation_size(c.reltoastrelid)),'') from pg_class c where c.oid='public.coins'::regclass
union all
select 'avg tuple bytes', round(avg(pg_column_size(c.*)))::text, 'max ' || max(pg_column_size(c.*)) from public.coins c;
