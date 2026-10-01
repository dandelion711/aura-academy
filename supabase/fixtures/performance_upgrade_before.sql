begin;

insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('f1000000-0000-4000-8000-000000000001','notification-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Notification admin"}'),
('f1000000-0000-4000-8000-000000000002','notification-teacher1@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Teacher one"}'),
('f1000000-0000-4000-8000-000000000003','notification-teacher2@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Teacher two"}'),
('f1000000-0000-4000-8000-000000000004','notification-student1@example.invalid',now(),'{"role":"student"}','{"full_name":"Student one"}'),
('f1000000-0000-4000-8000-000000000005','notification-student2@example.invalid',now(),'{"role":"student"}','{"full_name":"Student two"}');
insert into public.classes(id,name,level,status) values('f2000000-0000-4000-8000-000000000001','Notification test cohort','B2','active');
insert into public.subjects(id,name) values
('f3000000-0000-4000-8000-000000000001','Notification subject one'),
('f3000000-0000-4000-8000-000000000002','Notification subject two');
insert into public.class_subjects(id,class_id,subject_id,created_at) values
('f4000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000001',now() - interval '2 months'),
('f4000000-0000-4000-8000-000000000002','f2000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000002',now() - interval '2 months');
insert into public.class_teachers(class_id,teacher_id) values
('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000002'),
('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000003');
insert into public.teaching_assignments(class_subject_id,teacher_id) values
('f4000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000002'),
('f4000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000003');
insert into public.class_enrollments(class_id,student_id,enrolled_at) values
('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000004',now() - interval '2 months'),
('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000005',now() - interval '2 months');

insert into public.classes(id,name,level,status) values('f2000000-0000-4000-8000-000000000002','Second cohort','B1','active');
insert into public.class_subjects(id,class_id,subject_id,created_at) values('f4000000-0000-4000-8000-000000000003','f2000000-0000-4000-8000-000000000002','f3000000-0000-4000-8000-000000000001',now()-interval '2 months');
insert into public.class_enrollments(class_id,student_id,enrolled_at) values('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000004',now()-interval '2 months');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date,80,'Original feedback',true);
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date,90,'Original feedback',true);
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date,30,'Original feedback',true);
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date,40,'Original feedback',true);
insert into public.class_enrollments(class_id,student_id,enrolled_at) values('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000005',now()-interval '2 months');
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000005',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date,75,'Historical second student',true);
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000005',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date,75,'Historical second student',true);
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000005',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date,75,'Historical second student',true);
select public.reconcile_monthly_report((select id from public.monthly_reports where student_id='f1000000-0000-4000-8000-000000000005'),array['f4000000-0000-4000-8000-000000000001','f4000000-0000-4000-8000-000000000002']::uuid[],'Remove second cohort from combined report');
create temporary table original_versions as select * from public.monthly_report_versions;
create temporary table original_notifications as select * from public.notifications;
