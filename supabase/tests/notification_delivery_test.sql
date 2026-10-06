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
select is((select jsonb_array_length(v.snapshot->'subjects') from public.monthly_report_versions v join public.monthly_reports r on r.id=v.report_id where r.student_id='f1000000-0000-4000-8000-000000000004' and v.revision=1),2,'Published snapshot contains all subjects');
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai') - interval '1 month')::date,90,'Good progress',true);
select is((select count(*) from public.notifications where kind='monthly_report' and recipient_id='f1000000-0000-4000-8000-000000000004'),1::bigint,'Retry of final submission does not duplicate publication');
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai') - interval '1 month')::date,95,'Correction',false);
select is((select revision from public.monthly_reports where student_id='f1000000-0000-4000-8000-000000000004'),1,'Draft correction leaves published report unchanged');
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai') - interval '1 month')::date,95,'Correction',true);
select is((select count(*) from public.notifications where kind='monthly_report' and recipient_id='f1000000-0000-4000-8000-000000000004'),2::bigint,'Submitted correction publishes one new version');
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
update public.lesson_homework set status='not_assigned' where lesson_id='f5000000-0000-4000-8000-000000000001';
select is((select count(*) from public.notifications where kind='homework' and recipient_id::text like 'f100%' and title='No homework assigned'),2::bigint,'Not assigned produces informational notifications');
update public.lesson_homework set status='completed' where lesson_id='f5000000-0000-4000-8000-000000000001';
select is((select count(*) from public.notifications where kind='homework' and recipient_id::text like 'f100%' and resolved_at is null),0::bigint,'Completed resolves homework exceptions');
update public.lesson_homework set status='incomplete' where lesson_id='f5000000-0000-4000-8000-000000000001';
select is((select count(*) from public.notifications where kind='homework' and recipient_id::text like 'f100%'),8::bigint,'A later return to incomplete creates a new event');

-- Explicit time inputs cover the Dubai calendar boundary without depending on today's date.
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
update public.cohort_student_billing set paid_through='2090-01-10' where student_id='f1000000-0000-4000-8000-000000000004';
select is(private.generate_payment_reminders('2090-01-03T04:59:59Z','f1000000-0000-4000-8000-000000000004'),0,'No reminder before 09:00 Dubai seven days ahead');
select is(private.generate_payment_reminders('2090-01-03T05:00:00Z','f1000000-0000-4000-8000-000000000004'),1,'Reminder at exactly 09:00 Dubai seven days ahead');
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
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
insert into public.announcements(id,title,body,author_id,audience) values('f6000000-0000-4000-8000-000000000002','Staff announcement','Message','f1000000-0000-4000-8000-000000000001','staff');
select is((select count(*) from public.notifications where event_key='announcement:f6000000-0000-4000-8000-000000000002' and recipient_id in ('f1000000-0000-4000-8000-000000000004','f1000000-0000-4000-8000-000000000005')),0::bigint,'Staff announcement never reaches students');
select throws_ok($$update public.announcements set audience='staff' where id='f6000000-0000-4000-8000-000000000001'$$,'P0001','Publish a new announcement to change its audience','Published audience cannot be reassigned');
select ok((public.notification_health()->>'missing_billing_dates')::integer >= 1,'Admin oversight identifies incomplete billing data');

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
update public.cohort_student_billing set paid_through='2090-01-10' where student_id='f1000000-0000-4000-8000-000000000004';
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
