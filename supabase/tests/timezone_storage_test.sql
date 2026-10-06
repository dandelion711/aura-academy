begin;
select plan(4);
select is((select count(*) from information_schema.columns where table_schema in ('public','private') and data_type='timestamp without time zone'),0::bigint,'Application schemas never store timezone-less timestamps');
select is((select data_type from information_schema.columns where table_schema='public' and table_name='lessons' and column_name='starts_at'),'timestamp with time zone','Actual lesson occurrences are instants');
select is((select data_type from information_schema.columns where table_schema='public' and table_name='subject_schedule_slots' and column_name='starts_at'),'time without time zone','Recurring wall-clock rules keep their separate named timezone');
select is((select data_type from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='birth_date'),'date','Birthdays remain dates without a shifting timestamp');
rollback;
