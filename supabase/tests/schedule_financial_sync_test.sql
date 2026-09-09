begin;
select no_plan();
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('f1000000-0000-4000-8000-000000000001','finance-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Finance admin"}'),
('f1000000-0000-4000-8000-000000000002','finance-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Finance teacher"}'),
('f1000000-0000-4000-8000-000000000003','finance-student@example.invalid',now(),'{"role":"student"}','{"full_name":"Finance student"}');
insert into public.classes(id,name,level,starts_on,ends_on) values
('f2000000-0000-4000-8000-000000000001','March to September cohort','B2','2026-03-02','2026-09-30');
insert into public.class_teachers(class_id,teacher_id) values
('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000002');
insert into public.subjects(id,name) values ('f3000000-0000-4000-8000-000000000001','Finance sync subject');
insert into public.class_subjects(id,class_id,subject_id) values
('f4000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001');

select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select public.set_class_student_membership('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000003',true);
insert into public.teaching_assignments(id,class_subject_id,teacher_id) values
('f5000000-0000-4000-8000-000000000001','f4000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000002');
select is((select (enrolled_at at time zone 'Asia/Dubai')::date from public.class_enrollments
  where student_id='f1000000-0000-4000-8000-000000000003'),'2026-03-02'::date,'Portal registration begins student billing at the cohort start');
select is((select starts_on from public.teaching_assignments where id='f5000000-0000-4000-8000-000000000001'),
  '2026-03-02'::date,'A new teacher assignment begins at the cohort start');
select public.save_cohort_student_billing('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000003',100,80,'AED');
select public.save_teacher_cohort_payment_terms('f1000000-0000-4000-8000-000000000002',
  '{"f2000000-0000-4000-8000-000000000001":{"amount":60,"currency":"AED"}}',null,'active');

create temporary table request(change jsonb,token text);
insert into request(change) values(jsonb_build_object('kind','create','class_id','f2000000-0000-4000-8000-000000000001',
  'class_subject_id','f4000000-0000-4000-8000-000000000001','teaching_assignment_id','f5000000-0000-4000-8000-000000000001',
  'day_of_week',1,'starts_at','17:00','duration_minutes',60,'timezone','Asia/Dubai','repeat_weeks',1,
  'effective_from','2026-03-02','effective_until',null,'paused',false,'historical',true,'reason','Import the complete cohort timetable'));
update request set token=public.preview_schedule_change('f6000000-0000-4000-8000-000000000001',change)->>'token';
select public.save_schedule_change('f6000000-0000-4000-8000-000000000001',change,'f7000000-0000-4000-8000-000000000001',token) from request;
select ok((select count(*)>20 from public.lessons where class_id='f2000000-0000-4000-8000-000000000001'),'Historical schedule contains the complete March to September series');
select is((select count(*) from public.student_lesson_charges where student_id='f1000000-0000-4000-8000-000000000003'),
  (select count(*) from public.lessons where class_id='f2000000-0000-4000-8000-000000000001'),'Every scheduled lesson is present in student billing');
select is((select count(*) from public.lesson_teachers lt join public.lessons l on l.id=lt.lesson_id
  where l.class_id='f2000000-0000-4000-8000-000000000001'),
  (select count(*) from public.lessons where class_id='f2000000-0000-4000-8000-000000000001'),'Every scheduled lesson is present in teacher payments');
select is((select min((starts_at at time zone 'Asia/Dubai')::date) from public.student_lesson_charges
  where student_id='f1000000-0000-4000-8000-000000000003'),'2026-03-02'::date,'Student billing does not start on the registration date');
select is((select min((l.starts_at at time zone 'Asia/Dubai')::date) from public.lesson_teachers lt join public.lessons l on l.id=lt.lesson_id
  where l.class_id='f2000000-0000-4000-8000-000000000001'),'2026-03-02'::date,'Teacher payments do not start on the assignment entry date');

update request set change=change||'{"kind":"change","effective_from":"2026-06-01","duration_minutes":90,"reason":"Longer summer lessons"}'::jsonb;
update request set token=public.preview_schedule_change('f6000000-0000-4000-8000-000000000001',change)->>'token';
select public.save_schedule_change('f6000000-0000-4000-8000-000000000001',change,'f7000000-0000-4000-8000-000000000002',token) from request;
select is((select count(*) from public.student_lesson_charges where student_id='f1000000-0000-4000-8000-000000000003'),
  (select count(*) from public.lessons where class_id='f2000000-0000-4000-8000-000000000001'),'Student billing stays synchronized after a schedule change');
select is((select count(*) from public.lesson_teachers lt join public.lessons l on l.id=lt.lesson_id
  where l.class_id='f2000000-0000-4000-8000-000000000001'),
  (select count(*) from public.lessons where class_id='f2000000-0000-4000-8000-000000000001'),'Teacher payments stay synchronized after a schedule change');
select is((select max(lt.rate_snapshot*l.duration_minutes/60) from public.lesson_teachers lt join public.lessons l on l.id=lt.lesson_id
  where l.class_id='f2000000-0000-4000-8000-000000000001'),90::numeric,'Changed lesson duration immediately updates teacher earnings');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000003',true);
select throws_ok($$select public.set_class_student_membership('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000003',false)$$,
  'P0001','Only administrators can change cohort membership','Non-admins cannot mutate cohort membership');
reset role;
select finish();
rollback;
