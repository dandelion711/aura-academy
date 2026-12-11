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
insert into public.lessons(id,class_id,class_subject_id,title,starts_at) values
('f5000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000001','f4000000-0000-4000-8000-000000000001','Notification test lesson',now());
select is((select count(*) from public.notifications where recipient_id::text like 'f100%'),0::bigint,'Generated completed homework is silent');

insert into public.lessons(class_id,class_subject_id,title,starts_at,status)
select class_id,id,'Evaluation month lesson',date_trunc('month',now() at time zone 'Asia/Dubai') - interval '15 days','completed'
from public.class_subjects where id::text like 'f400%';

select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
select throws_ok($$select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000004',date_trunc('month',now() at time zone 'Asia/Dubai')::date,80,'Too early',false)$$,'P0001','A completed month and a score from 0 to 100 are required','The active month cannot be evaluated');
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai') - interval '1 month')::date,80,'Draft feedback',false);
select is((select jsonb_array_length(required_subjects) from public.monthly_reports where student_id='f1000000-0000-4000-8000-000000000004'),2,'First draft freezes the full subject checklist');
select is((select count(*) from public.notifications where recipient_id='f1000000-0000-4000-8000-000000000004'),0::bigint,'Draft does not notify');
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai') - interval '1 month')::date,80,'Final feedback',true);
select is((select count(*) from public.notifications where recipient_id='f1000000-0000-4000-8000-000000000004'),0::bigint,'First submitted subject does not publish a partial report');
select throws_ok($$select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai') - interval '1 month')::date,100,'Forged',true)$$,'P0001','Not authorized to evaluate this subject','Teacher cannot submit another teacher subject');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000003',true);
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai') - interval '1 month')::date,90,'Good progress',true);
select is((select count(*) from public.notifications where kind='monthly_report' and recipient_id='f1000000-0000-4000-8000-000000000004'),1::bigint,'Final subject publishes exactly one combined notification');
select ok((select target->>'course_name'='Notification test cohort' and (target->>'subject_count')::int=2 and (target->>'withdrawn')::boolean=false and (target->>'is_update')::boolean=false and target ? 'month' from public.notifications where kind='monthly_report' and recipient_id='f1000000-0000-4000-8000-000000000004'),'Monthly report notification carries structured target metadata');
select is((select jsonb_array_length(v.snapshot->'subjects') from public.monthly_report_versions v join public.monthly_reports r on r.id=v.report_id where r.student_id='f1000000-0000-4000-8000-000000000004' and v.revision=1),2,'Published snapshot contains all subjects');
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai') - interval '1 month')::date,90,'Good progress',true);
select is((select count(*) from public.notifications where kind='monthly_report' and recipient_id='f1000000-0000-4000-8000-000000000004'),1::bigint,'Retry of final submission does not duplicate publication');
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai') - interval '1 month')::date,95,'Correction',false);
select is((select revision from public.monthly_reports where student_id='f1000000-0000-4000-8000-000000000004'),1,'Draft correction leaves published report unchanged');
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai') - interval '1 month')::date,95,'Correction',true);
select is((select count(*) from public.notifications where kind='monthly_report' and recipient_id='f1000000-0000-4000-8000-000000000004'),2::bigint,'Submitted correction publishes one new version');
select ok((select (n.target->>'is_update')::boolean=true from public.notifications n join public.monthly_report_versions v on n.event_key='report:'||v.id join public.monthly_reports r on r.id=v.report_id where r.student_id='f1000000-0000-4000-8000-000000000004' and v.revision=2),'Updated monthly report marks is_update=true in target');
select is((select (v.snapshot->'subjects'->1->>'score')::numeric from public.monthly_report_versions v join public.monthly_reports r on r.id=v.report_id where r.student_id='f1000000-0000-4000-8000-000000000004' and v.revision=1),90::numeric,'Previous report snapshot is immutable');

select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
update public.lesson_homework set status='incomplete',updated_by='f1000000-0000-4000-8000-000000000003' where lesson_id='f5000000-0000-4000-8000-000000000001';
select is((select count(*) from public.notifications where kind='homework' and recipient_id::text like 'f100%'),2::bigint,'Bulk homework change creates one notification for each student');
select ok((select bool_and((n.target->>'lesson_starts_at')::timestamptz=l.starts_at) from public.notifications n join public.lessons l on n.target->>'lesson'=l.id::text where n.kind='homework' and n.recipient_id::text like 'f100%'),'Homework notifications retain the lesson instant for client timezone conversion');
select ok((select bool_and(body=target->>'lesson_subject') from public.notifications where kind='homework' and recipient_id::text like 'f100%'),'Push message text does not embed a fixed Dubai date');
select ok((select bool_and(updated_by='f1000000-0000-4000-8000-000000000002') from public.lesson_homework where lesson_id='f5000000-0000-4000-8000-000000000001'),'Homework actor is stamped by the server');
update public.lesson_homework set status='incomplete' where lesson_id='f5000000-0000-4000-8000-000000000001';
select is((select count(*) from public.notifications where kind='homework' and recipient_id::text like 'f100%'),2::bigint,'Repeated status saves are silent');
update public.lesson_homework set status='poor' where lesson_id='f5000000-0000-4000-8000-000000000001';
select is((select count(*) from public.notifications where kind='homework' and recipient_id::text like 'f100%' and resolved_at is null),2::bigint,'New exception resolves the previous exception');
select ok((select bool_and(target->>'homework_status'='poor') from public.notifications where kind='homework' and recipient_id::text like 'f100%' and resolved_at is null),'Homework notifications include homework_status in target');
update public.lesson_homework set status='not_assigned' where lesson_id='f5000000-0000-4000-8000-000000000001';
select is((select count(*) from public.notifications where kind='homework' and recipient_id::text like 'f100%' and resolved_at is null),0::bigint,'Not assigned resolves prior homework notices without creating new alerts');
update public.lesson_homework set status='completed' where lesson_id='f5000000-0000-4000-8000-000000000001';
select is((select count(*) from public.notifications where kind='homework' and recipient_id::text like 'f100%' and resolved_at is null),0::bigint,'Completed resolves homework exceptions');
update public.lesson_homework set status='incomplete' where lesson_id='f5000000-0000-4000-8000-000000000001';
select is((select count(*) from public.notifications where kind='homework' and recipient_id::text like 'f100%'),6::bigint,'A later return to incomplete creates a new event');
-- Cancelling a lesson resolves any open homework notifications for that lesson.
update public.lessons set status='cancelled' where id='f5000000-0000-4000-8000-000000000001';
select is((select count(*) from public.notifications where kind='homework' and target->>'lesson'='f5000000-0000-4000-8000-000000000001' and resolved_at is null),0::bigint,'Cancelling a lesson resolves open homework notifications');
update public.lessons set status='scheduled' where id='f5000000-0000-4000-8000-000000000001';
-- Re-create an unread homework notice for downstream read-state checks.
update public.lesson_homework set status='poor' where lesson_id='f5000000-0000-4000-8000-000000000001';

-- Explicit time inputs cover the Dubai calendar boundary without depending on today's date.
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
update public.cohort_student_billing set paid_through='2090-01-10' where student_id='f1000000-0000-4000-8000-000000000004' and class_id='f2000000-0000-4000-8000-000000000001';
select is(private.generate_payment_reminders('2090-01-03T04:59:59Z','f1000000-0000-4000-8000-000000000004'),0,'No reminder before 09:00 Dubai seven days ahead');
select is(private.generate_payment_reminders('2090-01-03T05:00:00Z','f1000000-0000-4000-8000-000000000004'),1,'Reminder at exactly 09:00 Dubai seven days ahead');
select ok((select target->>'course_name'='Notification test cohort' and target->>'payment_state'='coverage_ending' from public.notifications where event_key='payment:f2000000-0000-4000-8000-000000000001:2090-01-10' and recipient_id='f1000000-0000-4000-8000-000000000004'),'Legacy payment reminder populates course_name and payment_state in target');
select is(private.generate_payment_reminders('2090-01-04T05:00:00Z','f1000000-0000-4000-8000-000000000004'),0,'Repeated scheduler run is idempotent');
update public.cohort_student_billing set paid_through='2090-02-10' where student_id='f1000000-0000-4000-8000-000000000004';
select is((select count(*) from public.notifications where kind='payment' and recipient_id='f1000000-0000-4000-8000-000000000004' and resolved_at is null),0::bigint,'Coverage extension resolves the old reminder');
select is(private.generate_payment_reminders('2090-02-07T05:00:00Z','f1000000-0000-4000-8000-000000000004'),1,'Scheduler recovers a missed reminder inside the remaining window');
select is(private.generate_payment_reminders('2090-02-07T05:00:00Z','f1000000-0000-4000-8000-000000000005'),0,'Missing paid-through date produces no reminder');
update public.cohort_student_billing set paid_through='2090-03-10' where student_id='f1000000-0000-4000-8000-000000000004';
select is(private.generate_payment_reminders('2090-03-11T05:00:00Z','f1000000-0000-4000-8000-000000000004'),0,'No belated seven-day reminder after expiry');

-- RLS and function privileges are exercised as authenticated users, not as the owner.
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000004',true);
select is((select count(*) from public.notifications where recipient_id='f1000000-0000-4000-8000-000000000005'),0::bigint,'Student cannot read another inbox');
select is((select count(*) from public.subject_performance),0::bigint,'Students cannot read drafts or partial subject submissions');
select is((select count(*) from public.monthly_report_versions),2::bigint,'Student can read their own published versions');
select throws_ok($$update public.notifications set title='Forged'$$,'42501','permission denied for table notifications','Recipient cannot alter notification content');
select throws_ok($$select private.generate_payment_reminders()$$,'42501','permission denied for function generate_payment_reminders','Browser cannot invoke the scheduler');
select throws_ok($$insert into public.subject_performance(class_subject_id,student_id,period_start,score,updated_by) values('f4000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000004',current_date,100,'f1000000-0000-4000-8000-000000000004')$$,'42501','permission denied for table subject_performance','Direct evaluation writes cannot bypass publication workflow');
select public.mark_notifications_read((select id from public.notifications where read_at is null limit 1));
select is((select count(*) from public.notifications where read_at is not null),1::bigint,'Reading one notification leaves the others unread');
select public.mark_notifications_read();
select is((select count(*) from public.notifications where read_at is null),0::bigint,'Mark all read persists all existing read states');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000005',true);
select is((select count(*) from public.notifications where read_at is not null),0::bigint,'Read updates do not affect another student');
select is((select count(*) from public.monthly_report_versions),0::bigint,'Student cannot read another student report');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
select throws_ok($$insert into public.announcements(title,body,author_id,audience) values('Forbidden global','Message','f1000000-0000-4000-8000-000000000002','students')$$,'42501','new row violates row-level security policy for table "announcements"','Teachers cannot broadcast schoolwide');
insert into public.announcements(id,title,body,author_id,class_id,audience) values('f6000000-0000-4000-8000-000000000001','Cohort announcement','Message','f1000000-0000-4000-8000-000000000002','f2000000-0000-4000-8000-000000000001','students');
reset role;
select is((select count(*) from public.notifications where event_key='announcement:f6000000-0000-4000-8000-000000000001'),2::bigint,'Cohort announcement reaches exactly its two students');
select ok((select bool_and(target ? 'author_name') from public.notifications where event_key='announcement:f6000000-0000-4000-8000-000000000001'),'Announcement notifications include author_name in target');
-- Bounded enrollment with future left_at still receives cohort announcements.
update public.class_enrollments set left_at='2095-01-01T00:00:00Z' where class_id='f2000000-0000-4000-8000-000000000001' and student_id='f1000000-0000-4000-8000-000000000004';
insert into public.announcements(id,title,body,author_id,class_id,audience) values('f6000000-0000-4000-8000-000000000003','Bounded cohort announcement','Message','f1000000-0000-4000-8000-000000000002','f2000000-0000-4000-8000-000000000001','students');
select is((select count(*) from public.notifications where event_key='announcement:f6000000-0000-4000-8000-000000000003' and recipient_id='f1000000-0000-4000-8000-000000000004'),1::bigint,'Student with future left_at receives cohort announcements');
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
insert into public.announcements(id,title,body,author_id,audience) values('f6000000-0000-4000-8000-000000000002','Staff announcement','Message','f1000000-0000-4000-8000-000000000001','staff');
select is((select count(*) from public.notifications where event_key='announcement:f6000000-0000-4000-8000-000000000002' and recipient_id in ('f1000000-0000-4000-8000-000000000004','f1000000-0000-4000-8000-000000000005')),0::bigint,'Staff announcement never reaches students');
select throws_ok($$update public.announcements set audience='staff' where id='f6000000-0000-4000-8000-000000000001'$$,'P0001','Publish a new announcement to change its audience','Published audience cannot be reassigned');
select ok((public.notification_health()->>'missing_billing_dates')::integer >= 1,'Admin oversight identifies incomplete billing data');
select ok((public.notification_health() ? 'push_pending') and (public.notification_health() ? 'push_failed_24h'),'Notification health includes passive push queue metrics');
select is((select count(*) from public.notifications where recipient_id='f1000000-0000-4000-8000-000000000001' and kind<>'announcement'),0::bigint,'Notification health never inserts admin notifications');

-- Disabled homework feature suppresses homework notifications.
insert into public.classes(id,name,level,status,learning_features) values
('f2000000-0000-4000-8000-000000000002','No homework cohort','B1','active','{"classwork":true,"homework":false,"attendance":true,"exams":true}'::jsonb);
insert into public.class_subjects(id,class_id,subject_id) values
('f4000000-0000-4000-8000-000000000004','f2000000-0000-4000-8000-000000000002','f3000000-0000-4000-8000-000000000001');
insert into public.class_teachers(class_id,teacher_id) values
('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002');
insert into public.teaching_assignments(class_subject_id,teacher_id) values
('f4000000-0000-4000-8000-000000000004','f1000000-0000-4000-8000-000000000002');
insert into public.class_enrollments(class_id,student_id,enrolled_at) values
('f2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000004',now() - interval '1 month');
insert into public.lessons(id,class_id,class_subject_id,title,starts_at) values
('f5000000-0000-4000-8000-000000000002','f2000000-0000-4000-8000-000000000002','f4000000-0000-4000-8000-000000000004','No-HW lesson',now());
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
update public.lesson_homework set status='incomplete' where lesson_id='f5000000-0000-4000-8000-000000000002';
select is((select count(*) from public.notifications where kind='homework' and target->>'lesson'='f5000000-0000-4000-8000-000000000002'),0::bigint,'Disabled homework feature produces no homework notifications');

-- Certificate issuance notifies active student; revocation never notifies.
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
insert into public.course_assessments(class_id,student_id,midterm_score,final_score,performance_score) values
('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000004',80,85,90);
insert into public.certificates(id,student_id,class_id,template_id,title,credential_code,language_code,details,issued_by) values
('f7000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000004','f2000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','','','ENG','{"course_name":"Notification test cohort","student_name":"Student one","awarding_organization":"Aura Academy","qualification":"B2","starts_on":"2026-01-01","ends_on":"2026-06-01","hours":"120","issue_date":"2026-09-29","issuer_position":"Admin","issuer_email":"admin@example.invalid"}','f1000000-0000-4000-8000-000000000001');
select is((select count(*) from public.notifications where kind='certificate' and event_key='certificate:f7000000-0000-4000-8000-000000000001'),1::bigint,'Certificate issuance notifies the active student');
select ok((select target->>'view'='performance' and target->>'cohort'='f2000000-0000-4000-8000-000000000001' and target->>'course_name'='Notification test cohort' from public.notifications where event_key='certificate:f7000000-0000-4000-8000-000000000001'),'Certificate notification includes structured target');
update public.certificates set revoked_at=now(),revocation_reason='Administrative correction' where id='f7000000-0000-4000-8000-000000000001';
select is((select count(*) from public.notifications where kind='certificate' and recipient_id='f1000000-0000-4000-8000-000000000004'),1::bigint,'Certificate revocation never creates a notification');

-- Unmarked past-lesson attendance daily digest and auto-resolution.
insert into public.lessons(id,class_id,class_subject_id,title,starts_at,duration_minutes,status) values
('f5000000-0000-4000-8000-000000000003','f2000000-0000-4000-8000-000000000001','f4000000-0000-4000-8000-000000000001','Past unmarked lesson','2091-06-10T06:00:00Z',60,'scheduled');
insert into public.lesson_teachers(lesson_id,teacher_id) values
('f5000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000002');
-- At 13:00 Dubai (09:00Z): lesson ended 2h ago (07:00Z), local hour 13 < 18 and < 12h elapsed -> silent.
select is(private.generate_unmarked_attendance_digests('2091-06-10T09:00:00Z'),0,'Unmarked attendance digest waits until 18:00 local or 12h after lesson end');
-- At 18:00 Dubai (14:00Z): fires once with unmarked_count=1.
select is(private.generate_unmarked_attendance_digests('2091-06-10T14:00:00Z'),1,'Unmarked attendance digest fires at 18:00 local time');
select ok((select (target->>'unmarked_count')::int=1 and target->>'digest_date'='2091-06-10' from public.notifications where kind='attendance' and recipient_id='f1000000-0000-4000-8000-000000000002' and event_key='attendance-unmarked:2091-06-10'),'Attendance digest carries unmarked_count and digest_date');
select is(private.generate_unmarked_attendance_digests('2091-06-10T15:00:00Z'),0,'Repeated attendance digest run on same day is idempotent');
-- Mark attendance for both students -> next run auto-resolves the open digest.
insert into public.attendance(lesson_id,student_id,status,marked_by) values
('f5000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000004','present','f1000000-0000-4000-8000-000000000002'),
('f5000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000005','present','f1000000-0000-4000-8000-000000000002');
select is(private.generate_unmarked_attendance_digests('2091-06-10T16:00:00Z'),0,'No new digest after attendance is marked');
select ok((select resolved_at is not null from public.notifications where kind='attendance' and recipient_id='f1000000-0000-4000-8000-000000000002' and event_key='attendance-unmarked:2091-06-10'),'Marking attendance auto-resolves open attendance digest');

-- Service-only sync_course_platform_notifications RPC: cohort UUID enrichment, reactivation, resolve rules, and isolation from legacy reminders.
select ok(not has_function_privilege('authenticated','public.sync_course_platform_notifications(jsonb,jsonb)','EXECUTE'),'Authenticated users cannot call sync_course_platform_notifications');
select ok(has_function_privilege('service_role','public.sync_course_platform_notifications(jsonb,jsonb)','EXECUTE'),'Service role can call sync_course_platform_notifications');
select public.sync_course_platform_notifications(
  jsonb_build_array(
    jsonb_build_object(
      'recipient_id','f1000000-0000-4000-8000-000000000004',
      'kind','payment',
      'event_key','payment-due:managed-c1:2091-07-01',
      'title','Payment due soon',
      'body','Managed cohort: payment is due on 01 Jul 2091.',
      'target',jsonb_build_object('view','billing','due_date','2091-07-01','course_name','Managed cohort','payment_state','due_soon'),
      'course_platform_id','managed-c1',
      'reactivate',true
    )
  ),
  '[]'::jsonb
);
select is((select target->>'cohort' from public.notifications where event_key='payment-due:managed-c1:2091-07-01'),private.course_platform_uuid('managed-c1')::text,'sync_course_platform_notifications populates target.cohort from course_platform_id');
-- Running legacy payment reminders must NOT resolve managed payment-due notifications!
select private.generate_payment_reminders('2091-07-01T06:00:00Z','f1000000-0000-4000-8000-000000000004');
select ok((select resolved_at is null from public.notifications where event_key='payment-due:managed-c1:2091-07-01'),'Legacy payment reminders do not resolve managed payment alerts');
-- Prefix resolve with keep_event_keys resolves stale keys and keeps active keys; reactivate=true reopens resolved notice.
select public.sync_course_platform_notifications(
  '[]'::jsonb,
  jsonb_build_array(jsonb_build_object('recipient_id','f1000000-0000-4000-8000-000000000004','event_key_prefix','payment-due:managed-c1:','keep_event_keys','[]'::jsonb))
);
select ok((select resolved_at is not null from public.notifications where event_key='payment-due:managed-c1:2091-07-01'),'Prefix resolve closes stale managed payment alerts');
select public.sync_course_platform_notifications(
  jsonb_build_array(
    jsonb_build_object(
      'recipient_id','f1000000-0000-4000-8000-000000000004',
      'kind','payment',
      'event_key','payment-due:managed-c1:2091-07-01',
      'title','Payment due soon',
      'body','Managed cohort: reactivated.',
      'target',jsonb_build_object('view','billing','due_date','2091-07-01','course_name','Managed cohort','payment_state','due_soon'),
      'course_platform_id','managed-c1',
      'reactivate',true
    )
  ),
  '[]'::jsonb
);
select ok((select resolved_at is null and body='Managed cohort: reactivated.' from public.notifications where event_key='payment-due:managed-c1:2091-07-01'),'sync_course_platform_notifications reactivates resolved notices when reactivate=true');

-- Retention pruning removes >365d read/resolved notices while preserving unread open notices.
insert into public.notifications(recipient_id,kind,event_key,title,body,target,read_at,resolved_at) values
('f1000000-0000-4000-8000-000000000005','announcement','old-read-notice','Old read','Body','{"view":"announcements"}',now() - interval '400 days',null),
('f1000000-0000-4000-8000-000000000005','announcement','old-unread-notice','Old unread','Body','{"view":"announcements"}',null,null);
select private.run_notification_schedule();
select is((select count(*) from public.notifications where event_key='old-read-notice'),0::bigint,'Schedule prunes read notifications older than 365 days');
select is((select count(*) from public.notifications where event_key='old-unread-notice'),1::bigint,'Schedule retains unread unresolved notifications');

-- Subject changes are deliberate, audited, and cannot silently alter published snapshots.
insert into public.subjects(id,name) values('f3000000-0000-4000-8000-000000000003','Notification subject three');
insert into public.class_subjects(id,class_id,subject_id,created_at) values('f4000000-0000-4000-8000-000000000003','f2000000-0000-4000-8000-000000000001','f3000000-0000-4000-8000-000000000003',now() - interval '2 months');
insert into public.lessons(class_id,class_subject_id,title,starts_at,status) values('f2000000-0000-4000-8000-000000000001','f4000000-0000-4000-8000-000000000003','New subject lesson',date_trunc('month',now() at time zone 'Asia/Dubai') - interval '15 days','completed');
select is((select jsonb_array_length(required_subjects) from public.monthly_reports where student_id='f1000000-0000-4000-8000-000000000004'),2,'New subjects do not silently change the frozen checklist');
select public.reconcile_monthly_report((select id from public.monthly_reports where student_id='f1000000-0000-4000-8000-000000000004'),array['f4000000-0000-4000-8000-000000000001','f4000000-0000-4000-8000-000000000002','f4000000-0000-4000-8000-000000000003']::uuid[],'New subject added to this month');
select is((select revision from public.monthly_reports where student_id='f1000000-0000-4000-8000-000000000004'),2,'Adding an unsubmitted subject does not publish a partial revision');
select is((select count(*) from public.monthly_report_reconciliations where reason='New subject added to this month'),1::bigint,'Checklist reconciliation retains an audit record');
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai') - interval '1 month')::date,75,'New subject evaluation',true);
select is((select revision from public.monthly_reports where student_id='f1000000-0000-4000-8000-000000000004'),3,'Reconciled report publishes only after the newly required subject is submitted');
select ok(jsonb_array_length(public.monthly_report_progress((date_trunc('month',now() at time zone 'Asia/Dubai') - interval '1 month')::date)) >= 2,'Staff progress RPC includes students without an initialized report');
update public.cohort_student_billing set paid_through='2090-01-10' where student_id='f1000000-0000-4000-8000-000000000004' and class_id='f2000000-0000-4000-8000-000000000001';
select is(private.generate_payment_reminders('2090-01-05T05:00:00Z','f1000000-0000-4000-8000-000000000004'),1,'Restoring an old coverage date reactivates its existing reminder');
select is((select count(*) from public.notifications where event_key='payment:f2000000-0000-4000-8000-000000000001:2090-01-10' and recipient_id='f1000000-0000-4000-8000-000000000004'),1::bigint,'Restored coverage still has only one reminder per date');
-- Paused accounts cannot read stored notices or reports even with an old JWT.
update public.profiles set status='paused' where id='f1000000-0000-4000-8000-000000000004';
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000004',true);
select is((select count(*) from public.notifications),0::bigint,'Paused account cannot read notifications');
select is((select count(*) from public.monthly_report_versions),0::bigint,'Paused account cannot read published report snapshots');
reset role;
select * from finish();
rollback;
