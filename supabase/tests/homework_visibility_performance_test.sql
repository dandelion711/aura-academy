begin;
select no_plan();

insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('f1000000-0000-4000-8000-000000000001','homework-scale-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Scale admin"}'),
('f1000000-0000-4000-8000-000000000002','homework-scale-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Assigned teacher"}'),
('f1000000-0000-4000-8000-000000000003','homework-scale-other@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Other teacher"}'),
('f1000000-0000-4000-8000-000000000004','homework-scale-outsider@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Unassigned teacher"}');
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
select md5('homework-scale-student/'||i)::uuid,'homework-scale-student-'||i||'@example.invalid',now(),'{"role":"student"}'::jsonb,jsonb_build_object('full_name','Scale student '||i)
from generate_series(1,11) i;

-- 51 assigned lessons x 10 students crosses the 500-row page boundary.
-- One other teacher's lesson and one cancelled lesson must remain inaccessible.
create temporary table homework_scale_state(value jsonb);
insert into homework_scale_state
select jsonb_build_object(
  'courses',jsonb_build_array(jsonb_build_object('id','homework-scale','name','Large homework cohort','status','active','start','2099-01-01','end','2099-03-31','timezone','UTC','subjects',jsonb_build_array(jsonb_build_object('id','reading','name','Scale reading')))),
  'enrollments',(select jsonb_agg(jsonb_build_object('id','homework-scale-enrollment/'||i,'courseId','homework-scale','studentId',md5('homework-scale-student/'||i)::uuid,'from','2099-01-01','pauses','[]'::jsonb)) from generate_series(1,10) i),
  'sessions',(select jsonb_agg(jsonb_build_object('id','homework-scale-session/'||i,'courseId','homework-scale','subjectId','reading','date',(date '2099-01-01'+i-1)::text,'startsAt',((date '2099-01-01'+i-1)::timestamptz+interval '9 hours')::text,'minutes',60,'status',case when i=53 then 'cancelled' else 'planned' end,'teachers',jsonb_build_array(case when i=52 then 'f1000000-0000-4000-8000-000000000003' else 'f1000000-0000-4000-8000-000000000002' end))) from generate_series(1,53) i)
);
insert into private.course_platform_records(kind,id,course_id,student_id,data)
select kind,item->>'id',case when kind='courses' then item->>'id' else item->>'courseId' end,(item->>'studentId')::uuid,item
from homework_scale_state cross join lateral jsonb_each(value) k(kind,items) cross join lateral jsonb_array_elements(items) item;
select private.sync_course_projection(value,'f1000000-0000-4000-8000-000000000001') from homework_scale_state;

set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.lesson_homework_register),510::bigint,'Assigned teacher retains complete homework beyond one page');
select is((select count(*) from (select lesson_id,student_id from public.lesson_homework_register order by starts_at desc,lesson_id,student_id limit 500) page),500::bigint,'Teacher first page is complete');
select is((select count(*) from (select lesson_id,student_id from public.lesson_homework_register order by starts_at desc,lesson_id,student_id limit 500 offset 500) page),10::bigint,'Teacher second page retains the remaining history');
select is((select count(*) from public.lesson_homework_register where lesson_id=md5('aura/course-platform/homework-scale-session/52')::uuid),0::bigint,'Shared cohort membership does not expose another teacher session');
select is((select count(*) from public.lesson_homework_register where lesson_id=md5('aura/course-platform/homework-scale-session/53')::uuid),0::bigint,'Cancelled homework remains excluded');
select ok(not has_table_privilege('authenticated','private.course_platform_records','select'),'Indexed records remain private');

select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000003',true);
select is((select count(*) from public.lesson_homework_register),10::bigint,'Other teacher sees only their own session');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000004',true);
select is((select count(*) from public.lesson_homework_register),0::bigint,'Unassigned teacher cannot read homework');
select set_config('request.jwt.claim.sub',md5('homework-scale-student/1')::uuid::text,true);
select is((select count(*) from public.lesson_homework_register),52::bigint,'Student sees complete own non-cancelled homework');
select is((select count(*) from public.lesson_homework_register where student_id<>auth.uid()),0::bigint,'Peer homework remains private');
select set_config('request.jwt.claim.sub',md5('homework-scale-student/11')::uuid::text,true);
select is((select count(*) from public.lesson_homework_register),0::bigint,'Unenrolled student cannot read homework');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select is((select count(*) from public.lesson_homework_register),520::bigint,'Administrator retains all non-cancelled homework');
select ok(not has_table_privilege('anon','public.lesson_homework_register','select'),'Anonymous homework reads remain denied');
reset role;

-- Reassignment updates must use the new JSON, never a cached teacher list.
update private.course_platform_records set data=jsonb_set(data,'{teachers}','["f1000000-0000-4000-8000-000000000003"]'::jsonb)
where kind='sessions' and id='homework-scale-session/1';
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.lesson_homework_register),500::bigint,'Reassignment immediately removes prior teacher access');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000003',true);
select is((select count(*) from public.lesson_homework_register),20::bigint,'Reassignment immediately grants the assigned teacher access');
reset role;
update public.profiles set status='paused' where id='f1000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.lesson_homework_register),0::bigint,'Inactive teacher cannot read managed homework');
reset role;

select * from finish();
rollback;
