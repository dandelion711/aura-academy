begin;
select no_plan();

select private.sync_course_projection('{"courses":[{"id":"language-test","name":"Language test","languageCode":"ZHO","status":"active","start":"2026-10-01","timezone":"Asia/Shanghai","subjects":[]}],"enrollments":[],"sessions":[]}'::jsonb,null);
select is((select language from public.classes where course_platform_id='language-test'),'Chinese','Chinese selection is projected into certificate progress');

select private.sync_course_projection('{"courses":[{"id":"language-test","name":"Renamed course","languageCode":"ENG","status":"active","start":"2026-10-01","timezone":"Asia/Shanghai","subjects":[]}],"enrollments":[],"sessions":[]}'::jsonb,null);
select is((select language from public.classes where course_platform_id='language-test'),'English','Editing the course language updates progress');

select private.sync_course_projection('{"courses":[{"id":"language-test","name":"Historical record","status":"active","start":"2026-10-01","timezone":"Asia/Shanghai","subjects":[]}],"enrollments":[],"sessions":[]}'::jsonb,null);
select is((select language from public.classes where course_platform_id='language-test'),'English','Historical courses without language metadata preserve their existing language');
select throws_ok($$select private.sync_course_projection('{"courses":[{"id":"language-test","name":"Invalid language","languageCode":"XYZ","status":"active","start":"2026-10-01","timezone":"Asia/Shanghai","subjects":[]}],"enrollments":[],"sessions":[]}'::jsonb,null)$$,'P0001','Choose a course language from the language list','Invalid ISO language choices are rejected');
select is((select name from public.classes where course_platform_id='language-test'),'Historical record','Invalid language cannot partially update the course');

insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
('e2000000-0000-4000-8000-000000000001','language-admin@example.invalid','{"role":"admin"}','{"full_name":"Language Admin"}');
update public.profiles set status='active' where id='e2000000-0000-4000-8000-000000000001';
insert into private.course_platform_records(kind,id,data) values('courses','language-test','{"languageCode":"ZHO"}');
select set_config('request.jwt.claim.sub','e2000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is((select c->>'language_code' from jsonb_array_elements(private.certificate_directory()->'courses') c where c->>'name'='Historical record'),'ZHO','Authorized certificate issuance receives the saved language code');
reset role;
select ok(not has_function_privilege('anon','private.sync_course_projection(jsonb,uuid)','execute'),'Projection remains inaccessible to public callers');
select finish();
rollback;
