drop table if exists public._toast_test;
create table public._toast_test (id int, a text, b text) with (toast_tuple_target = 128);
alter table public._toast_test alter column b set storage external;
insert into public._toast_test values (1, 'x', (select string_agg(md5(i::text), '') from generate_series(1, 28) i));  -- row of about 900 bytes
select 'row bytes' k, pg_column_size(t.*)::text v from public._toast_test t
union all select 'toast bytes after insert', pg_relation_size(c.reltoastrelid)::text from pg_class c where c.oid = 'public._toast_test'::regclass
union all select 'b stored out of line?', (pg_column_size(b) < 100)::text from public._toast_test;
drop table public._toast_test;
