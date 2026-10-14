begin;
select no_plan();

insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('f2000000-0000-4000-8000-000000000001','homework-rpc-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Scale admin"}'),
('f2000000-0000-4000-8000-000000000002','homework-rpc-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Assigned teacher"}'),
('f2000000-0000-4000-8000-000000000003','homework-rpc-other@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Other teacher"}'),
('f2000000-0000-4000-8000-000000000004','homework-rpc-outsider@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Unassigned teacher"}');
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
select md5('homework-rpc-student/'||i)::uuid,'homework-rpc-student-'||i||'@example.invalid',now(),'{"role":"student"}'::jsonb,jsonb_build_object('full_name','Scale student '||i)
from generate_series(1,26) i;

-- 51 assigned lessons x 25 students exceeds the default 1,000-row API cap.
-- One other teacher's lesson and one cancelled lesson must remain inaccessible.
create temporary table homework_scale_state(value jsonb);
insert into homework_scale_state
select jsonb_build_object(
  'courses',jsonb_build_array(jsonb_build_object('id','homework-rpc','name','Large homework cohort','status','active','start','2099-01-01','end','2099-03-31','timezone','UTC','subjects',jsonb_build_array(jsonb_build_object('id','reading','name','Scale reading')))),
  'enrollments',(select jsonb_agg(jsonb_build_object('id','homework-rpc-enrollment/'||i,'courseId','homework-rpc','studentId',md5('homework-rpc-student/'||i)::uuid,'from','2099-01-01','pauses','[]'::jsonb)) from generate_series(1,25) i),
  'sessions',(select jsonb_agg(jsonb_build_object('id','homework-rpc-session/'||i,'courseId','homework-rpc','subjectId','reading','date',(date '2099-01-01'+i-1)::text,'startsAt',((date '2099-01-01'+i-1)::timestamptz+interval '9 hours')::text,'minutes',60,'status',case when i=53 then 'cancelled' else 'planned' end,'teachers',jsonb_build_array(case when i=52 then 'f2000000-0000-4000-8000-000000000003' else 'f2000000-0000-4000-8000-000000000002' end))) from generate_series(1,53) i)
);
insert into private.course_platform_records(kind,id,course_id,student_id,data)
select kind,item->>'id',case when kind='courses' then item->>'id' else item->>'courseId' end,(item->>'studentId')::uuid,item
from homework_scale_state cross join lateral jsonb_each(value) k(kind,items) cross join lateral jsonb_array_elements(items) item;
select private.sync_course_projection(value,'f2000000-0000-4000-8000-000000000001') from homework_scale_state;


select ok(not (select prosecdef from pg_proc where oid='public.staff_homework_history()'::regprocedure),'Homework RPC runs as the caller');
select ok(not has_function_privilege('anon','public.staff_homework_history()','execute'),'Anonymous RPC execution is revoked');
select ok(not has_function_privilege('anon','private.course_visible_lesson_ids()','execute'),'Anonymous callers cannot execute the private scope helper');
select ok(not has_function_privilege('anon','private.readable_cohort_ids()','execute'),'Anonymous callers cannot execute the private cohort helper');
select ok(not has_function_privilege('anon','private.homework_staff_subject_ids()','execute'),'Anonymous callers cannot execute the private subject helper');
select set_config('request.jwt.claim.sub','f2000000-0000-4000-8000-000000000002',true);
select is(array(select unnest(private.course_visible_lesson_ids()) order by 1),array(select id from public.lessons where private.course_lesson_visible(id) order by id),'Cached teacher scope matches the original per-lesson helper');
select is(array(select unnest(private.readable_cohort_ids()) order by 1),array(select id from public.classes where private.is_teacher_of_class(id) or private.is_student_in_class(id) or private.can_read_managed_cohort_history(id) order by id),'Cached teacher cohorts match the original membership and history rules');
select is(array(select unnest(private.homework_staff_subject_ids()) order by 1),array(select id from public.class_subjects where private.is_teacher_of_subject(id) order by id),'Cached teacher subjects match the original subject rules');
select set_config('request.jwt.claim.sub','f2000000-0000-4000-8000-000000000001',true);
select is(array(select unnest(private.course_visible_lesson_ids()) order by 1),array(select id from public.lessons where private.course_lesson_visible(id) order by id),'Cached admin scope matches the original per-lesson helper');
select is(array(select unnest(private.readable_cohort_ids()) order by 1),array(select id from public.classes where private.is_teacher_of_class(id) or private.is_student_in_class(id) or private.can_read_managed_cohort_history(id) order by id),'Cached admin cohorts match the original membership and history rules');
select set_config('request.jwt.claim.sub',md5('homework-rpc-student/1')::uuid::text,true);
select is(array(select unnest(private.course_visible_lesson_ids()) order by 1),array(select id from public.lessons where private.course_lesson_visible(id) order by id),'Cached student scope matches the original per-lesson helper');
select is(array(select unnest(private.readable_cohort_ids()) order by 1),array(select id from public.classes where private.is_teacher_of_class(id) or private.is_student_in_class(id) or private.can_read_managed_cohort_history(id) order by id),'Cached student cohorts match the original membership and history rules');
set local role authenticated;
select set_config('request.jwt.claim.sub','f2000000-0000-4000-8000-000000000002',true);
select is(jsonb_array_length(public.staff_homework_history()),1275,'One RPC returns the complete teacher history beyond 1,000 rows');
select is(public.staff_homework_history(),(select jsonb_agg(to_jsonb(h) order by starts_at desc,lesson_id,student_id) from (select lesson_id,class_id,class_name,class_subject_id,subject_name,starts_at,student_id,student_name,status from public.lesson_homework_register) h),'RPC fields, permissions and ordering match the invoker view exactly');
select set_config('request.jwt.claim.sub','f2000000-0000-4000-8000-000000000003',true);
select is(jsonb_array_length(public.staff_homework_history()),25,'Other teacher sees only their assigned session');
select set_config('request.jwt.claim.sub','f2000000-0000-4000-8000-000000000004',true);
select is(public.staff_homework_history(),'[]'::jsonb,'Unassigned teacher receives an empty history');
select set_config('request.jwt.claim.sub',md5('homework-rpc-student/1')::uuid::text,true);
select throws_ok('select public.staff_homework_history()','42501','An active staff account is required','Students cannot call the staff RPC');
select set_config('request.jwt.claim.sub','f2000000-0000-4000-8000-000000000001',true);
select is(jsonb_array_length(public.staff_homework_history()),1300,'Admin retains complete non-cancelled homework');
select is(public.staff_homework_history(),(select jsonb_agg(to_jsonb(h) order by starts_at desc,lesson_id,student_id) from (select lesson_id,class_id,class_name,class_subject_id,subject_name,starts_at,student_id,student_name,status from public.lesson_homework_register) h),'Admin RPC matches the existing history exactly');
reset role;
update private.course_platform_records set data=jsonb_set(data,'{teachers}','["f2000000-0000-4000-8000-000000000003"]'::jsonb) where kind='sessions' and id='homework-rpc-session/1';
set local role authenticated;
select set_config('request.jwt.claim.sub','f2000000-0000-4000-8000-000000000002',true);
select is(jsonb_array_length(public.staff_homework_history()),1250,'Reassignment immediately removes prior teacher access');
reset role;
update public.profiles set status='paused' where id='f2000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub','f2000000-0000-4000-8000-000000000002',true);
select throws_ok('select public.staff_homework_history()','42501','An active staff account is required','Paused teachers cannot call the RPC');
select set_config('request.jwt.claim.sub','',true);
select throws_ok('select public.staff_homework_history()','42501','An active staff account is required','Missing identity cannot call the RPC');
reset role;
set local role anon;
select throws_ok('select public.staff_homework_history()','42501','permission denied for function staff_homework_history','Anonymous calls are denied');
reset role;
select * from finish();
rollback;
