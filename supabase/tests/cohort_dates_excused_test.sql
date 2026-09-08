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
set local role authenticated;
select public.set_cohort_dates('d2000000-0000-4000-8000-000000000001','2099-01-01','2099-01-29');
do $$ declare change jsonb; begin
  change:=jsonb_build_object('kind','create','class_id','d2000000-0000-4000-8000-000000000001',
    'class_subject_id','d4000000-0000-4000-8000-000000000001','teaching_assignment_id','d5000000-0000-4000-8000-000000000001',
    'day_of_week',extract(dow from date '2099-01-01'),'starts_at','08:00','duration_minutes',60,'timezone','Asia/Dubai',
    'effective_from','2099-01-01','effective_until',null,'repeat_weeks',1,'paused',false,'historical',false,'reason','Initial teaching plan');
  perform public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,gen_random_uuid(),
    public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change)->>'token');
end $$;
update public.classes set status='active', is_active=true where id='d2000000-0000-4000-8000-000000000001';
select is((select count(*) from public.lessons),5::bigint,'Dates beyond the old 90-day horizon generate the full range');
select is((select min(starts_at) from public.lessons),'2099-01-01T04:00:00Z'::timestamptz,'Beginning date is inclusive in schedule timezone');
select is((select max(starts_at) from public.lessons),'2099-01-29T04:00:00Z'::timestamptz,'Ending date is inclusive');
select is((select count(*) from public.lesson_teachers),5::bigint,'Every scheduled occurrence has its teacher');
select is((select count(*) from public.lesson_attendance_register),10::bigint,'Future attendance registers appear for both students');
select is((select count(*) from public.lesson_homework_register),10::bigint,'Future homework registers appear for both students');
select public.set_cohort_dates('d2000000-0000-4000-8000-000000000001','2099-01-01','2099-01-29');
select is((select count(*) from public.lessons),5::bigint,'Saving the same range is idempotent');
select throws_ok($$select public.set_cohort_dates('d2000000-0000-4000-8000-000000000001','2099-02-01','2099-01-01')$$,'P0001','Choose a beginning date and an ending date on or after it','Reversed date range is rejected');
update public.billing_accounts set default_lesson_price=100, discounted_lesson_price=80, currency='AED' where student_id in ('d1000000-0000-4000-8000-000000000003','d1000000-0000-4000-8000-000000000004');
insert into public.payments(student_id,amount,currency,description) values ('d1000000-0000-4000-8000-000000000003',160,'AED','Two lessons');
select is((select paid_through from public.billing_accounts where student_id='d1000000-0000-4000-8000-000000000003'),'2099-01-08'::date,'Payment initially covers the first two lessons');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.lesson_attendance_register),10::bigint,'Assigned teacher can see future attendance');
select is((select count(*) from public.lesson_homework_register),10::bigint,'Assigned teacher can see future homework');
select throws_ok($$select public.set_cohort_dates('d2000000-0000-4000-8000-000000000001','2099-01-01','2099-02-01')$$,'P0001','Only administrators can change cohort dates','Teacher cannot change cohort dates');
insert into public.attendance(lesson_id,student_id,status)
select id,'d1000000-0000-4000-8000-000000000003','excused' from public.lessons where starts_at='2099-01-01T04:00:00Z';
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000003',true);
select is((select coverage_status from public.student_lesson_coverage where starts_at='2099-01-01T04:00:00Z'),'excused','Teacher excused status reaches student billing');
select is((select amount_paid from public.student_lesson_coverage where starts_at='2099-01-01T04:00:00Z'),0::numeric,'Excused lesson consumes no payment');
select is((select charge from public.student_lesson_coverage where starts_at='2099-01-01T04:00:00Z'),0::numeric,'Excused lesson has zero charge');
select is((select paid_through from public.billing_accounts),'2099-01-15'::date,'Excused lesson releases credit to the next unpaid lesson');
select is((select count(*) from public.lesson_attendance_register),5::bigint,'Student sees own future attendance');
select is((select count(*) from public.lesson_homework_register),5::bigint,'Student sees own future homework');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000004',true);
select is((select coverage_status from public.student_lesson_coverage where starts_at='2099-01-01T04:00:00Z'),'unpaid','One student being excused does not waive another student');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000002',true);
update public.attendance set status='absent' where student_id='d1000000-0000-4000-8000-000000000003';
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
select is((select paid_through from public.billing_accounts where student_id='d1000000-0000-4000-8000-000000000003'),'2099-01-08'::date,'Correcting excused to absent restores the charge');
update public.attendance set status='excused' where student_id='d1000000-0000-4000-8000-000000000003';
delete from public.attendance where student_id='d1000000-0000-4000-8000-000000000003';
select is((select paid_through from public.billing_accounts where student_id='d1000000-0000-4000-8000-000000000003'),'2099-01-08'::date,'Removing an excused mark restores allocation');
-- Preserve existing records and funding when changing the cohort boundaries.
insert into public.attendance(lesson_id,student_id,status)
select id,'d1000000-0000-4000-8000-000000000003','present' from public.lessons where starts_at='2099-01-08T04:00:00Z';
select public.set_cohort_dates('d2000000-0000-4000-8000-000000000001','2099-01-15','2099-01-22');
select is((select count(*) from public.lessons where status='scheduled'),2::bigint,'Shortening the range excludes only out-of-range occurrences');
select is((select count(*) from public.attendance),1::bigint,'Boundary edits preserve attendance records');
select is((select count(*) from public.lesson_attendance_register),4::bigint,'Attendance hides occurrences excluded by cohort dates');
select is((select count(*) from public.lesson_homework_register),4::bigint,'Homework hides occurrences excluded by cohort dates');
select is((select paid_through from public.billing_accounts where student_id='d1000000-0000-4000-8000-000000000003'),'2099-01-22'::date,'Removed future occurrences release billing credit');
select public.set_cohort_dates('d2000000-0000-4000-8000-000000000001','2099-01-01','2099-01-29');
select is((select count(*) from public.lessons),5::bigint,'Extending restores original occurrences without duplicates');
select is((select count(*) from public.lessons where status='scheduled'),5::bigint,'Extending restores the full timetable');
select is((select count(*) from public.attendance),1::bigint,'Attendance is retained when dates are restored');
-- A deliberate cancellation must stay cancelled on a later range edit.
update public.lessons set status='cancelled' where starts_at='2099-01-29T04:00:00Z';
select public.set_cohort_dates('d2000000-0000-4000-8000-000000000001','2099-01-01','2099-02-05');
select is((select status::text from public.lessons where starts_at='2099-01-29T04:00:00Z'),'cancelled','Date extension does not undo deliberate cancellations');
select is((select count(*) from public.lessons where starts_at='2099-02-05T04:00:00Z'),1::bigint,'Extending the end date generates new occurrences');
insert into public.lessons(class_id,class_subject_id,subject_schedule_slot_id,title,starts_at,status)
values ('d2000000-0000-4000-8000-000000000001','d4000000-0000-4000-8000-000000000001','d6000000-0000-4000-8000-000000000001','Historical lesson',now()-interval '1 day','completed');
insert into public.attendance(lesson_id,student_id,status)
select id,'d1000000-0000-4000-8000-000000000003','present' from public.lessons where title='Historical lesson';
select public.set_cohort_dates('d2000000-0000-4000-8000-000000000001','2099-02-01','2099-02-05');
select is((select status::text from public.lessons where title='Historical lesson'),'completed','Moving the beginning date preserves past lesson history');
select is((select count(*) from public.attendance a join public.lessons l on l.id=a.lesson_id where l.title='Historical lesson'),1::bigint,'Past attendance survives moving cohort dates');
select * from finish();
rollback;
