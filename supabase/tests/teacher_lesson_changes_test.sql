begin;
select no_plan();
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('d1000000-0000-4000-8000-000000000001','dates-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Dates admin"}'),
('d1000000-0000-4000-8000-000000000002','dates-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Dates teacher"}'),
('d1000000-0000-4000-8000-000000000003','dates-student@example.invalid',now(),'{"role":"student"}','{"full_name":"Dates student"}'),
('d1000000-0000-4000-8000-000000000004','dates-other@example.invalid',now(),'{"role":"student"}','{"full_name":"Dates other"}');
insert into public.classes(id,name,level) values ('d2000000-0000-4000-8000-000000000001','Dates cohort','B2');
insert into public.class_teachers(class_id,teacher_id) values ('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000002');
insert into public.class_enrollments(class_id,student_id,enrolled_at) values
('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000003','2020-01-01'),
('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000004','2020-01-01');
insert into public.subjects(id,name) values ('d3000000-0000-4000-8000-000000000001','Dates subject');
insert into public.class_subjects(id,class_id,subject_id) values ('d4000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000001');
insert into public.teaching_assignments(id,class_subject_id,teacher_id) values ('d5000000-0000-4000-8000-000000000001','d4000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000002');


select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
select public.set_cohort_dates('d2000000-0000-4000-8000-000000000001','2099-01-01','2099-01-29');
insert into public.subject_schedule_slots(id,class_id,class_subject_id,teaching_assignment_id,day_of_week,starts_at,duration_minutes,timezone,effective_from)
values ('d6000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000001','d4000000-0000-4000-8000-000000000001','d5000000-0000-4000-8000-000000000001',extract(dow from date '2099-01-01'),'17:00',60,'Asia/Dubai','2099-01-01');

update public.classes set status='active' where id='d2000000-0000-4000-8000-000000000001';
create temporary table change_test as select id as lesson_id, gen_random_uuid() as request_id, null::jsonb as preview, null::jsonb as result
from public.lessons where subject_schedule_slot_id='d6000000-0000-4000-8000-000000000001' and occurrence_on='2099-01-08';
grant all on change_test to authenticated;
insert into public.attendance(lesson_id,student_id,status,marked_by)
select lesson_id,'d1000000-0000-4000-8000-000000000003','present','d1000000-0000-4000-8000-000000000002' from change_test;
update public.billing_accounts set default_lesson_price=100 where student_id='d1000000-0000-4000-8000-000000000003';
insert into public.payments(student_id,amount,currency,description) values ('d1000000-0000-4000-8000-000000000003',500,'USD','Credit');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000002',true);
set local role authenticated;
select is((select status::text from public.classes where id='d2000000-0000-4000-8000-000000000001'),'active','Cohort is active');
update change_test set preview=public.preview_lesson_change(lesson_id,'reschedule','Teacher unavailable','2099-01-09 14:30Z');
select is((select preview->>'timezone' from change_test),'Asia/Dubai','Review uses the lesson scheduling timezone');
select is((select (preview->>'old_starts_at')::timestamptz from change_test),'2099-01-08 13:00Z'::timestamptz,'Preview retains old time');
select is((select starts_at from public.lessons where id=(select lesson_id from change_test)),'2099-01-08 13:00Z'::timestamptz,'Preview leaves lesson untouched');
update change_test set result=public.save_lesson_change(lesson_id,'reschedule','Teacher unavailable','2099-01-09 14:30Z',request_id,preview->>'token');
select is((select starts_at from public.lessons where id=(select lesson_id from change_test)),'2099-01-09 14:30Z'::timestamptz,'Teacher moves the same lesson');
select is((select occurrence_on from public.lessons where id=(select lesson_id from change_test)),'2099-01-08'::date,'Original recurrence anchor retained');
select is((select count(*) from public.lessons),5::bigint,'Moving a lesson adds no new records');
select is((select public.save_lesson_change(lesson_id,'reschedule','Teacher unavailable','2099-01-09 14:30Z',request_id,preview->>'token')=result from change_test),true,'Save retry is idempotent');
select throws_ok($$select public.save_lesson_change(lesson_id,'reschedule','Teacher unavailable','2099-01-10 14:30Z',request_id,preview->>'token') from change_test$$,'P0001','This request was already used for a different lesson change','Cannot reuse a request for another date');
select throws_ok($$select public.preview_lesson_change(lesson_id,'reschedule','Outside cohort','2099-02-01 14:30Z') from change_test$$,'P0001','Choose a lesson date within the cohort dates','Teacher cannot extend the cohort');
select throws_ok($$select public.preview_lesson_change(lesson_id,'reschedule','In the past','2020-01-01 14:30Z') from change_test$$,'P0001','Choose a future lesson date and time','Reject past target date');
select throws_ok($$select public.preview_lesson_change(lesson_id,'reschedule','Overlap','2099-01-15 13:00Z') from change_test$$,'P0001','This time overlaps another lesson for the cohort or teacher','Reject schedule conflict');
select throws_ok($$select public.preview_lesson_change(lesson_id,'cancel','Cancel','2099-01-09 14:30Z') from change_test$$,'P0001','Cancellation cannot change the lesson date','Cancellation cannot also move the lesson');
update change_test set preview=public.preview_lesson_change(lesson_id,'cancel','No lesson'),request_id=gen_random_uuid();
reset role;
update public.lessons set title='Changed after review' where id=(select lesson_id from change_test);
set local role authenticated;
select throws_ok($$select public.save_lesson_change(lesson_id,'cancel','No lesson',null,request_id,preview->>'token') from change_test$$,'P0001','The schedule changed. Review a fresh preview before saving','Stale review rejected');
update change_test set preview=public.preview_lesson_change(lesson_id,'cancel','No lesson');
update change_test set result=public.save_lesson_change(lesson_id,'cancel','No lesson',null,request_id,preview->>'token');
select is((select status::text from public.lessons where id=(select lesson_id from change_test)),'cancelled','Assigned teacher can cancel with a replacement');
select is((select count(*) from public.lessons),6::bigint,'Cancellation adds exactly one replacement');
select is((select ends_on from public.classes where id='d2000000-0000-4000-8000-000000000001'),'2099-02-05'::date,'Cancellation extends cohort for the replacement');
select is((select status::text from public.attendance where lesson_id=(select lesson_id from change_test)),'present','Attendance history preserved');
select is((select public.save_lesson_change(lesson_id,'cancel','No lesson',null,request_id,preview->>'token')=result from change_test),true,'Cancellation retries are idempotent');
reset role;
select private.sync_cohort_schedule('d2000000-0000-4000-8000-000000000001');
select is((select count(*) from public.lessons),6::bigint,'Schedule refresh does not duplicate replacements or moved lessons');
select is((select count(*) from public.payments),1::bigint,'Payment receipt preserved');
select is((select count(*) from public.student_lesson_charges where lesson_id=(select lesson_id from change_test) and lesson_price>0),0::bigint,'Cancelled lesson is no longer charged');
select ok(not has_function_privilege('anon','public.preview_lesson_change(uuid,text,text,timestamptz)','execute'),'Anonymous preview denied');
select ok(not has_function_privilege('anon','public.save_lesson_change(uuid,text,text,timestamptz,uuid,text)','execute'),'Anonymous save denied');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000003',true);
set local role authenticated;
select throws_ok($$select public.preview_lesson_change(lesson_id,'cancel','Student request') from change_test$$,'P0001','Only an administrator or the assigned teacher can cancel this lesson','Student cannot change a lesson');
reset role;
select finish();
rollback;
