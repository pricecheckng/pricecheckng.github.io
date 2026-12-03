set lock_timeout = '5s';
alter table public.coins reset (toast_tuple_target);
alter table public.coins alter column name set storage extended;
alter table public.coins alter column image_url set storage extended;
