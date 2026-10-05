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


insert into public.classes(id,name,level,starts_on,ends_on) values ('d2000000-0000-4000-8000-000000000002','Second cohort','B2','2099-01-01','2099-01-29');
update public.classes set starts_on='2099-01-01',ends_on='2099-01-29',regular_ends_on='2099-01-29' where id='d2000000-0000-4000-8000-000000000001';
insert into public.class_enrollments(class_id,student_id,enrolled_at) values
 ('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000003','2020-01-01'),
 ('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000004','2020-01-01');
insert into public.class_teachers(class_id,teacher_id) values ('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000002');
insert into public.class_subjects(id,class_id,subject_id) values ('d4000000-0000-4000-8000-000000000002','d2000000-0000-4000-8000-000000000002','d3000000-0000-4000-8000-000000000001');
insert into public.teaching_assignments(id,class_subject_id,teacher_id) values ('d5000000-0000-4000-8000-000000000002','d4000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000002');
insert into public.subject_schedule_slots(id,class_id,class_subject_id,teaching_assignment_id,day_of_week,starts_at,duration_minutes,timezone,effective_from) values
 ('d6000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000001','d4000000-0000-4000-8000-000000000001','d5000000-0000-4000-8000-000000000001',extract(dow from date '2099-01-01'),'17:00',60,'Asia/Dubai','2099-01-01'),
 ('d6000000-0000-4000-8000-000000000002','d2000000-0000-4000-8000-000000000002','d4000000-0000-4000-8000-000000000002','d5000000-0000-4000-8000-000000000002',extract(dow from date '2099-01-01'),'19:00',90,'Asia/Dubai','2099-01-01');
select is((select count(*) from public.cohort_student_billing),4::bigint,'Each student/cohort enrollment gets an independent account');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select public.save_cohort_student_billing('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000003',100,80,'AED');
select public.save_cohort_student_billing('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000003',250,200,'AED');
select public.save_cohort_student_billing('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000004',100,40,'AED');
select public.save_cohort_student_billing('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000004',70,60,'USD');
select is((select min(lesson_price) from public.student_lesson_charges where student_id='d1000000-0000-4000-8000-000000000003' and class_id='d2000000-0000-4000-8000-000000000001'),80::numeric,'First cohort uses its own student price');
select is((select min(lesson_price) from public.student_lesson_charges where student_id='d1000000-0000-4000-8000-000000000003' and class_id='d2000000-0000-4000-8000-000000000002'),200::numeric,'Same student has a different second cohort price');
select is((select min(lesson_price) from public.student_lesson_charges where student_id='d1000000-0000-4000-8000-000000000004' and class_id='d2000000-0000-4000-8000-000000000001'),40::numeric,'Second student has their own discount in the same cohort');
select throws_ok($$insert into public.payments(student_id,amount,currency,description) values('d1000000-0000-4000-8000-000000000003',100,'AED','Ambiguous')$$,
 'P0001','Choose a cohort for this payment','Multi-cohort receipts require a cohort');
insert into public.payments(id,student_id,class_id,amount,currency,description) values
 ('d7000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000003','d2000000-0000-4000-8000-000000000001',400,'AED','Only first cohort');
select is((select count(*) from public.student_lesson_coverage where student_id='d1000000-0000-4000-8000-000000000003' and class_id='d2000000-0000-4000-8000-000000000001' and coverage_status='paid'),2::bigint,'Shared payment covers earliest lessons across cohorts');
select is((select sum(amount_paid) from public.student_lesson_coverage where student_id='d1000000-0000-4000-8000-000000000003' and class_id='d2000000-0000-4000-8000-000000000002'),240::numeric,'Second cohort uses the same currency wallet');
select is((select sum(amount_paid) from public.student_lesson_coverage where student_id='d1000000-0000-4000-8000-000000000004'),0::numeric,'Payment does not leak to another student');
select is((select paid_through from public.cohort_student_billing where student_id='d1000000-0000-4000-8000-000000000003' and class_id='d2000000-0000-4000-8000-000000000001'),'2099-01-08'::date,'Coverage dates remain specific to each cohort');
select is((select paid_through from public.cohort_student_billing where student_id='d1000000-0000-4000-8000-000000000003' and class_id='d2000000-0000-4000-8000-000000000002'),'2099-01-01'::date,'Second cohort has coverage from the shared wallet');
select is((select paid_through from public.billing_accounts where student_id='d1000000-0000-4000-8000-000000000003'),'2099-01-01'::date,'Compatibility summary uses the least covered cohort');
select public.save_cohort_student_billing('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000003',250,150,'AED');
select is((select min(lesson_price) from public.student_lesson_charges where student_id='d1000000-0000-4000-8000-000000000003' and class_id='d2000000-0000-4000-8000-000000000001'),80::numeric,'Changing second cohort does not reprice the first');
select is((select min(lesson_price) from public.student_lesson_charges where student_id='d1000000-0000-4000-8000-000000000003' and class_id='d2000000-0000-4000-8000-000000000002'),150::numeric,'Future unpaid lessons use the changed cohort rate');
insert into public.payments(student_id,class_id,amount,currency,description) values
 ('d1000000-0000-4000-8000-000000000004','d2000000-0000-4000-8000-000000000002',60,'USD','Different currency cohort');
select is((select sum(amount_paid) from public.student_lesson_coverage where student_id='d1000000-0000-4000-8000-000000000004' and class_id='d2000000-0000-4000-8000-000000000002'),60::numeric,'Different cohort currency is supported');
savepoint currency_change_with_receipt;
select public.save_cohort_student_billing('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000003',100,80,'USD');
select ok(
  (select currency='USD' from public.cohort_student_billing where class_id='d2000000-0000-4000-8000-000000000001' and student_id='d1000000-0000-4000-8000-000000000003')
  and (select bool_and(currency='AED') from public.payments where class_id='d2000000-0000-4000-8000-000000000001' and student_id='d1000000-0000-4000-8000-000000000003'),
  'Future currency changes preserve existing receipt currencies'
);
rollback to savepoint currency_change_with_receipt;
release savepoint currency_change_with_receipt;
-- Cancellation releases credit to the shared wallet.
create temporary table cancellation as select id,gen_random_uuid() as request_id,public.preview_lesson_cancellation(id,'Cohort billing integration') as preview
from public.lessons where subject_schedule_slot_id='d6000000-0000-4000-8000-000000000001' and occurrence_on='2099-01-08';
select public.cancel_lesson_with_makeup(id,'Cohort billing integration',request_id,preview->>'token') from cancellation;
select is((select sum(amount_paid) from public.student_lesson_coverage where student_id='d1000000-0000-4000-8000-000000000003' and class_id='d2000000-0000-4000-8000-000000000001'),80::numeric,'Cancellation credit funds the next earliest eligible lesson');
select is((select paid_through from public.cohort_student_billing where student_id='d1000000-0000-4000-8000-000000000003' and class_id='d2000000-0000-4000-8000-000000000001'),'2099-01-01'::date,'Replacement coverage follows shared chronological allocation');
select is((select sum(amount_paid) from public.student_lesson_coverage where student_id='d1000000-0000-4000-8000-000000000003' and class_id='d2000000-0000-4000-8000-000000000002'),320::numeric,'Cancellation released credit is reused by the other cohort');
select is((select sum(amount_paid) from public.student_lesson_coverage where student_id='d1000000-0000-4000-8000-000000000003'),400::numeric,'Every receipt is allocated once across the shared wallet');
reset role;
savepoint unpriced_cohort;
update public.student_lesson_charges set lesson_price=null where student_id='d1000000-0000-4000-8000-000000000003' and class_id='d2000000-0000-4000-8000-000000000002';
select is((select sum(amount_paid) from public.student_lesson_coverage where student_id='d1000000-0000-4000-8000-000000000003' and class_id='d2000000-0000-4000-8000-000000000001'),400::numeric,'Unpriced cohort does not block funded lessons in other cohorts');
select is((select sum(amount_paid) from public.student_lesson_coverage where student_id='d1000000-0000-4000-8000-000000000003' and class_id='d2000000-0000-4000-8000-000000000002'),0::numeric,'Unpriced tuition cannot consume shared funds');
rollback to savepoint unpriced_cohort;
release savepoint unpriced_cohort;
set local role authenticated;
select public.save_teacher_cohort_payment_terms('d1000000-0000-4000-8000-000000000002',
 '{"d2000000-0000-4000-8000-000000000001":{"amount":50,"currency":"AED"},"d2000000-0000-4000-8000-000000000002":{"amount":90,"currency":"USD"}}',null,'active');
select is((select min(rate_snapshot) from public.lesson_teachers lt join public.lessons l on l.id=lt.lesson_id where l.class_id='d2000000-0000-4000-8000-000000000001' and l.status='scheduled'),50::numeric,'Teacher earns first cohort hourly rate');
select is((select min(rate_snapshot*l.duration_minutes/60) from public.lesson_teachers lt join public.lessons l on l.id=lt.lesson_id where l.class_id='d2000000-0000-4000-8000-000000000002' and l.status='scheduled'),135::numeric,'Same teacher earns different rate times actual second-cohort duration');
select throws_ok($$select public.save_teacher_cohort_payment_terms('d1000000-0000-4000-8000-000000000002','{"d2000000-0000-4000-8000-000000000001":{"amount":777,"currency":"AED"},"d2000000-0000-4000-8000-000000000099":{"amount":90,"currency":"USD"}}',null,'active')$$,
 '23503','insert or update on table "cohort_teacher_payment_rates" violates foreign key constraint "cohort_teacher_payment_rates_class_id_teacher_id_fkey"','Invalid teacher cohort makes the whole save fail');
select is((select hourly_rate from public.cohort_teacher_payment_rates where class_id='d2000000-0000-4000-8000-000000000001' and teacher_id='d1000000-0000-4000-8000-000000000002'),50::numeric,'Failed multi-cohort save does not partially change earlier rates');

-- The same cohort can pay several teachers independently; past snapshots do not change.
reset role;
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
 ('d1000000-0000-4000-8000-000000000005','cohort-second-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Second teacher"}');
insert into public.class_teachers(class_id,teacher_id) values ('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000005');
insert into public.teaching_assignments(id,class_subject_id,teacher_id,starts_on) values ('d5000000-0000-4000-8000-000000000005','d4000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000005','2020-01-01');
insert into public.lessons(id,class_id,class_subject_id,teaching_assignment_id,title,starts_at,duration_minutes)
 values('d8000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000001','d4000000-0000-4000-8000-000000000001','d5000000-0000-4000-8000-000000000001','Past earning','2025-01-01 12:00Z',60),
 ('d8000000-0000-4000-8000-000000000002','d2000000-0000-4000-8000-000000000001','d4000000-0000-4000-8000-000000000001','d5000000-0000-4000-8000-000000000005','Second teacher lesson','2099-01-03 12:00Z',60);
set local role authenticated;
select public.save_teacher_cohort_payment_terms('d1000000-0000-4000-8000-000000000005','{"d2000000-0000-4000-8000-000000000001":{"amount":110,"currency":"AED"}}',null,'active');
select public.save_teacher_cohort_payment_terms('d1000000-0000-4000-8000-000000000002','{"d2000000-0000-4000-8000-000000000001":{"amount":75,"currency":"AED"}}',null,'active');
select is((select rate_snapshot from public.lesson_teachers where lesson_id='d8000000-0000-4000-8000-000000000001'),50::numeric,'Past teacher earnings retain the agreed snapshot');
select is((select rate_snapshot from public.lesson_teachers where lesson_id='d8000000-0000-4000-8000-000000000002'),110::numeric,'Another teacher in the same cohort has an independent rate');
select is((select hourly_rate from public.cohort_teacher_payment_rates where class_id='d2000000-0000-4000-8000-000000000002' and teacher_id='d1000000-0000-4000-8000-000000000002'),90::numeric,'Changing one cohort teacher rate leaves other cohorts unchanged');
select throws_ok($$update public.billing_accounts set default_lesson_price=999 where student_id='d1000000-0000-4000-8000-000000000003'$$,
 'P0001','Set lesson prices on the student cohort billing account','Legacy editors cannot overwrite multiple cohort rates');
-- Privacy: students see their own cohort accounts; teachers see only their own payment terms.
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000003',true);
select is((select count(*) from public.cohort_student_billing),2::bigint,'Student sees only their own cohort accounts');
select throws_ok($$select public.save_cohort_student_billing('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000003',1,0,'AED')$$,'P0001','Only administrators can change cohort billing','Students cannot set their own rates');
select throws_ok($$update public.cohort_student_billing set paid_through='2099-12-31'$$,'42501','permission denied for table cohort_student_billing','Derived coverage cannot be directly changed');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.cohort_student_billing),0::bigint,'Teachers cannot read student billing terms');
select throws_ok($$select public.save_teacher_cohort_payment_terms('d1000000-0000-4000-8000-000000000002','{}',null,'active')$$,'P0001','Only administrators can change teacher payment terms','Teachers cannot set their own rates');
reset role;
select ok(not has_function_privilege('anon','public.save_cohort_student_billing(uuid,uuid,numeric,numeric,text)','EXECUTE'),'Anonymous users cannot change billing');

-- Two cohort reminders on the same date must not collapse into one student-wide notice.
update public.cohort_student_billing set paid_through='2090-01-10' where student_id='d1000000-0000-4000-8000-000000000003';
select is(private.generate_payment_reminders('2090-01-03T05:00:00Z','d1000000-0000-4000-8000-000000000003'),2,'Each cohort gets its own coverage reminder');
select is((select count(distinct target->>'cohort') from public.notifications where kind='payment' and recipient_id='d1000000-0000-4000-8000-000000000003' and resolved_at is null),2::bigint,'Reminders link to distinct cohort accounts');
update public.cohort_student_billing set paid_through='2090-02-10' where student_id='d1000000-0000-4000-8000-000000000003' and class_id='d2000000-0000-4000-8000-000000000001';
select is((select count(*) from public.notifications where kind='payment' and recipient_id='d1000000-0000-4000-8000-000000000003' and resolved_at is null),1::bigint,'Extending one cohort resolves only its own old reminder');
-- Correcting a receipt cannot silently rewrite the price once agreed.
delete from public.payments where student_id='d1000000-0000-4000-8000-000000000003' and class_id='d2000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select public.save_cohort_student_billing('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000003',120,100,'AED');
select is((select c.lesson_price from public.student_lesson_charges c join public.lessons l on l.id=c.lesson_id where c.student_id='d1000000-0000-4000-8000-000000000003' and l.subject_schedule_slot_id='d6000000-0000-4000-8000-000000000001' and l.occurrence_on='2099-01-01'),80::numeric,'Previously paid lesson keeps its price even after credit correction');
reset role;
select finish();
rollback;
