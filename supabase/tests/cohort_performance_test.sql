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
insert into public.lessons(class_id,class_subject_id,title,starts_at,status)
select class_id,id,'Month lesson',date_trunc('month',now() at time zone 'Asia/Dubai')-interval '15 days','completed' from public.class_subjects where id::text like 'f400%';
select is(jsonb_array_length(private.report_subjects('f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date)),3,'Actual lessons produce eligible subjects in both cohorts');
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date,80,'Cohort A',true);
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date,90,'Cohort A',true);
select is((select count(*) from public.monthly_report_versions),1::bigint,'Cohort A publishes before cohort B submits anything');
select is((select jsonb_array_length(snapshot->'subjects') from public.monthly_report_versions),2,'Cohort A snapshot contains only its subjects');
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date,30,'Cohort B',true);
select is((select count(*) from public.monthly_reports),2::bigint,'Each student-cohort-month has its own report');
select is((select count(*) from public.cohort_report_versions where is_latest),2::bigint,'Latest report view includes both cohorts independently');
select is((select count(distinct target->>'cohort') from public.notifications where kind='monthly_report'),2::bigint,'Notifications link to the correct cohort');
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date,40,'Revision B',true);
select is((select revision from public.monthly_reports where class_id='f2000000-0000-4000-8000-000000000001'),1,'B revision does not revise A');
select is((select count(*) from public.cohort_report_versions where is_latest),2::bigint,'Latest view excludes superseded revisions');
select throws_ok($$select public.reconcile_monthly_report((select id from public.monthly_reports where class_id='f2000000-0000-4000-8000-000000000001'),array['f4000000-0000-4000-8000-000000000003']::uuid[],'Wrong cohort')$$,'P0001','Invalid or duplicate subject selection','Reconciliation cannot move a subject across cohorts');
select public.reconcile_monthly_report((select id from public.monthly_reports where class_id='f2000000-0000-4000-8000-000000000002'),array[]::uuid[],'No evaluation required after enrollment correction');
select is((select jsonb_array_length(snapshot->'subjects') from public.cohort_report_versions where class_id='f2000000-0000-4000-8000-000000000002' and is_latest),0,'Withdrawing a report removes scores from the latest version');
select ok((select (snapshot->>'withdrawn')::boolean from public.cohort_report_versions where class_id='f2000000-0000-4000-8000-000000000002' and is_latest),'Withdrawal is explicit in the published snapshot');
select is((select count(*) from public.cohort_report_versions where class_id='f2000000-0000-4000-8000-000000000002'),3::bigint,'Withdrawal preserves earlier report versions');
select public.reconcile_monthly_report((select id from public.monthly_reports where class_id='f2000000-0000-4000-8000-000000000002'),array[]::uuid[],'Repeated withdrawal');
select is((select count(*) from public.cohort_report_versions where class_id='f2000000-0000-4000-8000-000000000002'),3::bigint,'Repeated withdrawal is idempotent');
select ok(not has_table_privilege('anon','public.cohort_report_versions','SELECT'),'Anonymous users cannot read cohort reports');
select ok(not has_table_privilege('authenticated','public.cohort_report_versions','INSERT'),'Clients cannot insert report snapshots through the view');
select ok(not has_function_privilege('authenticated','private.cohort_report_subjects(uuid,date,uuid)','EXECUTE'),'Eligibility helper is not an unscoped client endpoint');
update public.class_enrollments set left_at=date_trunc('month',now() at time zone 'Asia/Dubai')::date where class_id='f2000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000004',true);
select is((select count(*) from public.cohort_report_versions),4::bigint,'Student sees own cohort versions');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000005',true);
select is((select count(*) from public.cohort_report_versions),0::bigint,'Another student sees no report versions');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.cohort_report_versions),0::bigint,'Teacher cannot read private student report snapshots');
select is(jsonb_array_length(public.monthly_report_progress((date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date)),2,'Teacher progress includes only own cohort and retains its two former eligible students');
reset role;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
-- Canonical managed state: imported subject creation time must not erase history.
create temporary table audit_state(value jsonb);
insert into audit_state values(jsonb_build_object(
 'courses',jsonb_build_array(jsonb_build_object('id','managed','name','Managed','start','2026-01-01','end',null,'status','active','timezone','UTC','subjects',jsonb_build_array(jsonb_build_object('id','speaking','name','Managed speaking')))),
 'enrollments',jsonb_build_array(jsonb_build_object('id','enrollment','courseId','managed','studentId','f1000000-0000-4000-8000-000000000005','from','2026-01-01','until',null,'pauses',jsonb_build_array(jsonb_build_object('from','2026-01-01','until','2090-01-01')))),
 'sessions',jsonb_build_array(jsonb_build_object('id','managed-lesson','courseId','managed','subjectId','speaking','date',to_char(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '15 days','YYYY-MM-DD'),'startsAt',date_trunc('month',now() at time zone 'Asia/Dubai')-interval '15 days','minutes',60,'status','delivered','teachers','[]'::jsonb))));
insert into private.course_platform_records(kind,id,course_id,student_id,data)
select kind,item->>'id',case when kind='courses' then item->>'id' else item->>'courseId' end,(item->>'studentId')::uuid,item from audit_state cross join lateral jsonb_each(value) k(kind,items) cross join lateral jsonb_array_elements(items) item;
select private.sync_course_projection(value,'f1000000-0000-4000-8000-000000000001') from audit_state;
select is((select count(*) from jsonb_array_elements(private.report_subjects('f1000000-0000-4000-8000-000000000005',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date)) item where item->>'class_id'=private.course_platform_uuid('managed')::text),0::bigint,'A full-month pause excludes the managed cohort');
update private.course_platform_records set data=jsonb_set(data,'{pauses}','[]'::jsonb) where kind='enrollments' and id='enrollment';
select is((select count(*) from jsonb_array_elements(private.report_subjects('f1000000-0000-4000-8000-000000000005',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date)) item where item->>'class_id'=private.course_platform_uuid('managed')::text),1::bigint,'Actual participation qualifies despite subject being imported this month');
update private.course_platform_records set data=jsonb_set(data,'{until}',to_jsonb(to_char(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '2 months','YYYY-MM-DD'))) where kind='enrollments' and id='enrollment';
insert into private.course_platform_records(kind,id,course_id,student_id,data) select kind,'returning',course_id,student_id,data||jsonb_build_object('id','returning','from',to_char(date_trunc('month',now() at time zone 'Asia/Dubai'),'YYYY-MM-DD'),'until',null) from private.course_platform_records where kind='enrollments' and id='enrollment';
select is((select count(*) from jsonb_array_elements(private.report_subjects('f1000000-0000-4000-8000-000000000005',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date)) item where item->>'class_id'=private.course_platform_uuid('managed')::text),0::bigint,'A gap between enrollment periods is not eligible');
update private.course_platform_records set data=data||jsonb_build_object('from','2026-01-01','until',null) where kind='enrollments' and id='returning';
update private.course_platform_records set data=jsonb_set(data,'{status}','"cancelled"'::jsonb) where kind='sessions' and id='managed-lesson';
select is((select count(*) from jsonb_array_elements(private.report_subjects('f1000000-0000-4000-8000-000000000005',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date)) item where item->>'class_id'=private.course_platform_uuid('managed')::text),0::bigint,'Cancelled-only months require no evaluation');
select * from finish();
rollback;
