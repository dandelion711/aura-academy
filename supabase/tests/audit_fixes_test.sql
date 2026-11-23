begin;
select plan(12);

select ok(not has_function_privilege('anon', 'public.get_exchange_rate(text,text)', 'EXECUTE'), 'anon cannot read exchange rate RPC');
select ok(not has_function_privilege('authenticated', 'public.get_exchange_rate(text,text)', 'EXECUTE'), 'authenticated cannot read exchange rate RPC');
select ok(not has_function_privilege('authenticated', 'public.upsert_exchange_rate(text,text,numeric,date,text)', 'EXECUTE'), 'authenticated cannot write exchange rate RPC');
select ok(not has_function_privilege('authenticated', 'public.user_has_course_records(uuid)', 'EXECUTE'), 'authenticated cannot call user_has_course_records');
select ok(not has_function_privilege('authenticated', 'public.verify_course_maintenance_token(text)', 'EXECUTE'), 'authenticated cannot call verify_course_maintenance_token');

select is(public.get_exchange_rate('USD', 'RUP'), null, 'missing exchange rate returns null');
select is((public.upsert_exchange_rate('usd', 'rup', 16.1, '2026-11-23', 'cbpmr')->>'rate')::numeric, 16.1, 'upsert_exchange_rate saves normalized currency rate');
select is(public.get_exchange_rate('USD', 'RUP')->>'date', '2026-11-23', 'get_exchange_rate reads saved date');
select is((public.upsert_exchange_rate('USD', 'RUP', 16.25, '2026-11-24', 'cbpmr')->>'rate')::numeric, 16.25, 'upsert_exchange_rate updates existing pair');

insert into auth.users(id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
values ('aa550000-0000-4000-8000-000000000001', 'arch-teacher@example.invalid', now(), '{"role":"teacher"}'::jsonb, '{"full_name":"Archived Teacher"}'::jsonb);
update public.profiles set status = 'archived', role = 'teacher' where id = 'aa550000-0000-4000-8000-000000000001';
select is((select status::text from public.profiles where id = 'aa550000-0000-4000-8000-000000000001'), 'archived', 'teacher profile supports archived status');

select is(public.user_has_course_records('aa550000-0000-4000-8000-000000000001'), false, 'unreferenced teacher has no course records');
insert into private.course_platform_records(kind, id, course_id, data)
values ('sessions', 'sess-arch-1', 'course-arch-1', jsonb_build_object('id', 'sess-arch-1', 'courseId', 'course-arch-1', 'teachers', jsonb_build_array('aa550000-0000-4000-8000-000000000001')));
select is(public.user_has_course_records('aa550000-0000-4000-8000-000000000001'), true, 'user_has_course_records detects teacher inside sessions array');

select * from finish();
rollback;
