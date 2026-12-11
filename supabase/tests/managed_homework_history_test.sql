begin;
select no_plan();

insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('e1000000-0000-4000-8000-000000000001','homework-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Homework admin"}'),
('e1000000-0000-4000-8000-000000000002','homework-student@example.invalid',now(),'{"role":"student"}','{"full_name":"Homework student"}'),
('e1000000-0000-4000-8000-000000000003','homework-peer@example.invalid',now(),'{"role":"student"}','{"full_name":"Homework peer"}'),
('e1000000-0000-4000-8000-000000000004','homework-outsider@example.invalid',now(),'{"role":"student"}','{"full_name":"Homework outsider"}'),
('e1000000-0000-4000-8000-000000000005','homework-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Unassigned teacher"}');

create temporary table homework_state(value jsonb);
insert into homework_state values ('{
  "courses": [
    {"id":"homework-history","name":"Ended enrollment","start":"2026-05-26","end":"2026-09-22","status":"active","timezone":"Asia/Shanghai","subjects":[{"id":"reading","name":"Homework history reading"}]},
    {"id":"homework-future","name":"Future end date","start":"2099-01-01","end":"2099-01-30","status":"active","timezone":"UTC","subjects":[{"id":"reading","name":"Homework future reading"}]}
  ],
  "enrollments": [
    {"id":"history-student","courseId":"homework-history","studentId":"e1000000-0000-4000-8000-000000000002","from":"2026-05-26","until":"2026-09-23","pauses":[]},
    {"id":"history-peer","courseId":"homework-history","studentId":"e1000000-0000-4000-8000-000000000003","from":"2026-05-26","until":"2026-09-23","pauses":[]},
    {"id":"future-student","courseId":"homework-future","studentId":"e1000000-0000-4000-8000-000000000002","from":"2099-01-01","until":"2099-01-31","pauses":[]}
  ],
  "sessions": [
    {"id":"history-first","courseId":"homework-history","subjectId":"reading","date":"2026-05-26","startsAt":"2026-05-26T09:00:00Z","minutes":60,"status":"delivered","teachers":[]},
    {"id":"history-last","courseId":"homework-history","subjectId":"reading","date":"2026-09-22","startsAt":"2026-09-22T09:00:00Z","minutes":60,"status":"delivered","teachers":[]},
    {"id":"future-first","courseId":"homework-future","subjectId":"reading","date":"2099-01-01","startsAt":"2099-01-01T09:00:00Z","minutes":60,"status":"planned","teachers":[]}
  ]
}'::jsonb);
insert into private.course_platform_records(kind,id,course_id,student_id,data)
select kind,item->>'id',case when kind='courses' then item->>'id' else item->>'courseId' end,(item->>'studentId')::uuid,item
from homework_state cross join lateral jsonb_each(value) k(kind,items) cross join lateral jsonb_array_elements(items) item;
select private.sync_course_projection(value,'e1000000-0000-4000-8000-000000000001') from homework_state;
select private.sync_course_projection(value,'e1000000-0000-4000-8000-000000000001') from homework_state;
select is((select count(*) from public.lesson_homework),5::bigint,'Bounded enrollment generates homework idempotently');

set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.lesson_homework),3::bigint,'Student owns three generated homework rows');
select is((select count(*) from public.lesson_homework_register),3::bigint,'Ended and future bounded enrollments retain visible homework');
select is((select count(*) from public.classes),2::bigint,'Both managed cohorts remain readable');
select is((select count(*) from public.lessons),3::bigint,'Lessons remain readable for the homework view join');
select is((select count(*) from public.class_subjects),2::bigint,'Homework subject names remain readable');
select is((select count(*) from public.lesson_homework_register where subject_name is null),0::bigint,'Homework includes subject names');
select is((select count(*) from public.lesson_homework_register where student_id<>auth.uid()),0::bigint,'Peer homework is private even within the same cohort');
select is((select count(*) from public.classes where course_platform_id='homework-history' and private.is_student_in_class(id)),0::bigint,'Historical read access does not turn ended enrollment into active membership');
select is((select count(*) from public.classes where course_platform_id='homework-future' and private.is_student_in_class(id)),1::bigint,'Active bounded enrollment with future left_at counts as active membership');
update public.lesson_homework set status='incomplete' where student_id=auth.uid();
select is((select count(*) from public.lesson_homework where status='incomplete'),0::bigint,'Historical read access does not grant homework writes');
select ok(not has_function_privilege('anon','private.can_read_managed_cohort_history(uuid)','EXECUTE'),'Anonymous users cannot call the history helper');

select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000003',true);
select is((select count(*) from public.lesson_homework_register),2::bigint,'Peer sees only their own cohort homework');
select is((select count(*) from public.classes),1::bigint,'Peer cannot read the other managed cohort');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000004',true);
select is((select count(*) from public.lesson_homework_register),0::bigint,'Unenrolled student cannot read homework');
select is((select count(*) from public.classes),0::bigint,'Unenrolled student cannot read managed cohorts');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000005',true);
select is((select count(*) from public.lesson_homework_register),0::bigint,'Unassigned teacher cannot read homework');
select is((select count(*) from public.classes),0::bigint,'Unassigned teacher cannot read managed cohorts');
reset role;

-- Archived courses are retained by the course service, so their homework must
-- survive the same security-invoker joins as active courses.
update homework_state set value=jsonb_set(value,'{courses,0,status}','"archived"'::jsonb);
select private.sync_course_projection(value,'e1000000-0000-4000-8000-000000000001') from homework_state;
update private.course_platform_records set data=jsonb_set(data,'{status}','"archived"'::jsonb) where kind='courses' and id='homework-history';
set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.lesson_homework_register),3::bigint,'Archiving retains own homework history');
reset role;
update public.profiles set status='paused' where id='e1000000-0000-4000-8000-000000000002';
set local role authenticated;
select is((select count(*) from public.lesson_homework_register),0::bigint,'Inactive account cannot read managed homework history');
reset role;

select * from finish();
rollback;
