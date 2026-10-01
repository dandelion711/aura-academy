begin;
select no_plan();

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
select is(jsonb_array_length(private.report_subjects('f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date)),3,'Checklist contains subjects from both cohorts even with no lessons');
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date,80,'Audit',true);
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date,90,'Audit',true);
select is((select count(*) from public.monthly_report_versions),0::bigint,'Fully submitted first cohort is blocked by the second cohort');
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date,30,'Audit',true);

select is((select count(*) from public.monthly_reports),1::bigint,'Both cohorts share one student-month report');
select is((select count(distinct item->>'class_id') from public.monthly_report_versions v cross join lateral jsonb_array_elements(v.snapshot->'subjects') item),2::bigint,'Published report preserves both cohort identities');
select is((select count(*) from public.subject_performance where class_subject_id in ('f4000000-0000-4000-8000-000000000001','f4000000-0000-4000-8000-000000000003')),2::bigint,'Same global subject in two cohorts stores distinct evaluations');
select is((select avg(score) from public.subject_performance),200::numeric/3,'Combined classwork mixes the first cohort scores with second cohort score');
select is((select count(*) from public.notifications where kind='monthly_report'),1::bigint,'Two cohorts produce a single combined notification');
-- Project a learner paused throughout the target month; reports still require that cohort.
select private.sync_course_projection(jsonb_build_object('courses',jsonb_build_array(jsonb_build_object('id','audit-paused','name','Paused audit cohort','start','2026-01-01','end',null,'status','active','timezone','UTC','subjects',jsonb_build_array(jsonb_build_object('id','speaking','name','Audit speaking')))),'enrollments',jsonb_build_array(jsonb_build_object('courseId','audit-paused','studentId','f1000000-0000-4000-8000-000000000005','from','2026-01-01','until',null,'pauses',jsonb_build_array(jsonb_build_object('from','2026-01-01','until','2090-01-01')))),'sessions','[]'::jsonb),'f1000000-0000-4000-8000-000000000001');
select set_config('aura.course_projection','on',true);
update public.class_subjects set created_at=now()-interval '2 months' where class_id=private.course_platform_uuid('audit-paused');
select is((select count(*) from jsonb_array_elements(private.report_subjects('f1000000-0000-4000-8000-000000000005',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date)) item where item->>'class_id'=private.course_platform_uuid('audit-paused')::text),1::bigint,'Full-month pause is lost before report checklist calculation');
select private.sync_course_projection(jsonb_build_object('courses','[]'::jsonb,'sessions','[]'::jsonb,'enrollments',jsonb_build_array(
 jsonb_build_object('courseId','audit-paused','studentId','f1000000-0000-4000-8000-000000000005','from','2026-01-01','until',(date_trunc('month',now())-interval '2 months')::date,'pauses','[]'::jsonb),
 jsonb_build_object('courseId','audit-paused','studentId','f1000000-0000-4000-8000-000000000005','from',date_trunc('month',now())::date,'until',null,'pauses','[]'::jsonb))),'f1000000-0000-4000-8000-000000000001');
select is((select count(*) from jsonb_array_elements(private.report_subjects('f1000000-0000-4000-8000-000000000005',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date)) item where item->>'class_id'=private.course_platform_uuid('audit-paused')::text),1::bigint,'Enrollment gap month is incorrectly required after projection merges periods');
select * from finish();
rollback;
