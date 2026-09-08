begin;
select no_plan();
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('b1000000-0000-4000-8000-000000000001','billing-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Billing admin"}'),
('b1000000-0000-4000-8000-000000000002','billing-student@example.invalid',now(),'{"role":"student"}','{"full_name":"Billing student"}'),
('b1000000-0000-4000-8000-000000000003','billing-other@example.invalid',now(),'{"role":"student"}','{"full_name":"Other student"}'),
('b1000000-0000-4000-8000-000000000004','billing-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Billing teacher"}');
insert into public.classes(id,name,level) values ('b2000000-0000-4000-8000-000000000001','Billing cohort','B2');
insert into public.class_enrollments(class_id,student_id,enrolled_at) values
('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000002','2099-01-01T00:00:00Z');
insert into public.lessons(id,class_id,title,starts_at) values
('b3000000-0000-4000-8000-000000000000','b2000000-0000-4000-8000-000000000001','Before enrollment','2098-12-31T09:00:00Z'),
('b3000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001','First','2099-01-01T20:00:00Z'),
('b3000000-0000-4000-8000-000000000002','b2000000-0000-4000-8000-000000000001','Second same Dubai day','2099-01-02T08:00:00Z'),
('b3000000-0000-4000-8000-000000000003','b2000000-0000-4000-8000-000000000001','Third','2099-01-03T08:00:00Z');
select is((select count(*) from public.student_lesson_coverage),3::bigint,'Only lessons after enrollment are billed');
select is((select count(*) from public.student_lesson_coverage where coverage_status='price_not_set'),3::bigint,'Zero default price is unconfigured, not free tuition');
select is((select paid_through from public.billing_accounts where student_id='b1000000-0000-4000-8000-000000000002'),null::date,'No synthetic coverage without a price or payments');
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000001',true);
set local role authenticated;
update public.billing_accounts set default_lesson_price=100, discounted_lesson_price=75, price_per_lesson=100, currency='AED'
where student_id='b1000000-0000-4000-8000-000000000002';
select is((select discounted_lesson_price from public.billing_accounts where student_id='b1000000-0000-4000-8000-000000000002'),75::numeric,'Admin price persists on a fresh SELECT');
select is((select discount_percent from public.billing_accounts where student_id='b1000000-0000-4000-8000-000000000002'),25::numeric,'Discount is generated');
select throws_ok($$update public.billing_accounts set paid_through='2099-12-31'$$,'42501','permission denied for table billing_accounts','Even admins cannot directly set derived coverage');
select throws_ok($$update public.billing_accounts set opening_paid_through='2099-12-31'$$,'42501','permission denied for table billing_accounts','Opening coverage cannot be rewritten by admins');
insert into public.payments(id,student_id,amount,currency,description) values
('b4000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000002',100,'AED','First receipt');
select is((select coverage_status from public.student_lesson_coverage where title='First'),'paid','First lesson paid in full');
select is((select amount_paid from public.student_lesson_coverage where title='Second same Dubai day'),25::numeric,'Remainder partially funds the next lesson');
select is((select paid_through from public.billing_accounts where student_id='b1000000-0000-4000-8000-000000000002'),null::date,'Part-paid second lesson prevents claiming the whole date is covered');
-- Exact same ID, matching the UI retry, does not create duplicate credit.
insert into public.payments(id,student_id,amount,currency,description) values
('b4000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000002',100,'AED','First receipt') on conflict(id) do nothing;
select is((select sum(amount) from public.payments),100::numeric,'Retry is idempotent');
update public.billing_accounts set default_lesson_price=120, discounted_lesson_price=90 where student_id='b1000000-0000-4000-8000-000000000002';
select is((select lesson_price from public.student_lesson_coverage where title='First'),75::numeric,'Paid lesson retains agreed price');
select is((select lesson_price from public.student_lesson_coverage where title='Second same Dubai day'),75::numeric,'Part-paid lesson retains agreed price');
select is((select lesson_price from public.student_lesson_coverage where title='Third'),90::numeric,'Future unpaid lesson gets the new price');
insert into public.payments(id,student_id,amount,currency,description) values
('b4000000-0000-4000-8000-000000000002','b1000000-0000-4000-8000-000000000002',50,'AED','Top-up');
select is((select paid_through from public.billing_accounts where student_id='b1000000-0000-4000-8000-000000000002'),'2099-01-02'::date,'Top-up covers both lessons on the Dubai date');
select throws_ok($$insert into public.payments(student_id,amount,currency,description) values('b1000000-0000-4000-8000-000000000002',10,'USD','Wrong currency')$$,'P0001','Payment currency must match this cohort billing currency','Currency mismatches are rejected');
select throws_ok($$insert into public.payments(student_id,amount,currency,description) values('b1000000-0000-4000-8000-000000000002',0,'AED','Zero')$$,'P0001','Payment amount must be greater than zero','Zero payments are rejected');
select throws_ok($$insert into public.payments(student_id,amount,currency,description,paid_at) values('b1000000-0000-4000-8000-000000000002',10,'AED','Future',now()+interval '1 day')$$,'P0001','Payment date cannot be in the future','Future receipts cannot create credit');
select throws_ok($$update public.billing_accounts set currency='USD' where student_id='b1000000-0000-4000-8000-000000000002'$$,'P0001','Cannot change billing currency after payments have been recorded','Historical payments cannot be relabeled in a different currency');
update public.lessons set status='cancelled' where title='First';
select is((select coverage_status from public.student_lesson_coverage where title='First'),'cancelled','Cancellation is shown in the ledger');
select is((select amount_paid from public.student_lesson_coverage where title='Third'),75::numeric,'Cancelled lesson frees credit for the next lesson');
update public.lessons set status='scheduled' where title='First';
select is((select amount_paid from public.student_lesson_coverage where title='Third'),0::numeric,'Restoring a lesson recalculates allocation');
insert into public.payments(student_id,amount,currency,description) values('b1000000-0000-4000-8000-000000000002',200,'AED','Advance');
select is((select paid_through from public.billing_accounts where student_id='b1000000-0000-4000-8000-000000000002'),'2099-01-03'::date,'Coverage ends at last known lesson');
select is((select sum(amount) from public.payments)-(select sum(amount_paid) from public.student_lesson_coverage),110::numeric,'Overpayment remains unallocated credit');
insert into public.lessons(id,class_id,title,starts_at) values
('b3000000-0000-4000-8000-000000000004','b2000000-0000-4000-8000-000000000001','Fourth','2099-01-04T08:00:00Z');
select is((select paid_through from public.billing_accounts where student_id='b1000000-0000-4000-8000-000000000002'),'2099-01-04'::date,'New scheduled lessons consume existing credit automatically');
update public.lessons set starts_at='2099-01-05T08:00:00Z' where title='Fourth';
select is((select paid_through from public.billing_accounts where student_id='b1000000-0000-4000-8000-000000000002'),'2099-01-05'::date,'Rescheduling updates the paid-through date');
update public.class_enrollments set status='paused',left_at='2099-01-04T00:00:00Z' where student_id='b1000000-0000-4000-8000-000000000002';
select is((select count(*) from public.student_lesson_coverage),3::bigint,'Pausing enrollment excludes lessons after leaving');
select is((select paid_through from public.billing_accounts where student_id='b1000000-0000-4000-8000-000000000002'),'2099-01-03'::date,'Pausing preserves earlier coverage');
-- Students see only their own history, including after leaving the cohort.
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.student_lesson_coverage),3::bigint,'Student can read their historical coverage');
select throws_ok($$insert into public.payments(student_id,amount,currency,description) values('b1000000-0000-4000-8000-000000000002',10,'AED','Forged')$$,'42501','new row violates row-level security policy for table "payments"','Student cannot fabricate a payment');
select throws_ok($$delete from public.student_lesson_charges$$,'42501','permission denied for table student_lesson_charges','Student cannot edit the ledger');
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000003',true);
select is((select count(*) from public.student_lesson_coverage),0::bigint,'Another student cannot read coverage');
select is((select count(*) from public.payments),0::bigint,'Another student cannot read receipts');
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000004',true);
select is((select count(*) from public.student_lesson_coverage),0::bigint,'Teachers cannot read student finances');
reset role;
delete from public.payments where description='Advance';
select is((select paid_through from public.billing_accounts where student_id='b1000000-0000-4000-8000-000000000002'),'2099-01-02'::date,'Removing an incorrect payment rolls coverage back');
-- Migration-only opening coverage remains explicit and is not a fabricated receipt.
update public.cohort_student_billing set opening_paid_through='2099-01-02' where student_id='b1000000-0000-4000-8000-000000000002';
delete from public.payments;
select is((select paid_through from public.billing_accounts where student_id='b1000000-0000-4000-8000-000000000002'),'2099-01-02'::date,'Opening coverage survives without payment receipts');
select is((select count(*) from public.student_lesson_coverage where coverage_status='opening_coverage'),2::bigint,'Opening coverage identifies carried-over lessons');
select is((select sum(amount_paid) from public.student_lesson_coverage),0::numeric,'Opening coverage does not invent allocated cash');
-- Fractional prices use exact numeric arithmetic, and pauses do not create retrospective debt.
update public.billing_accounts set default_lesson_price=0.10, discounted_lesson_price=0.10, currency='AED' where student_id='b1000000-0000-4000-8000-000000000003';
insert into public.class_enrollments(class_id,student_id,enrolled_at,status,left_at) values
('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000003',now()-interval '10 days','paused',now()-interval '2 days');
insert into public.lessons(id,class_id,title,starts_at) values
('b3000000-0000-4000-8000-000000000005','b2000000-0000-4000-8000-000000000001','During pause',now()-interval '1 day');
update public.class_enrollments set status='active',left_at=null where student_id='b1000000-0000-4000-8000-000000000003';
select is((select count(*) from public.student_lesson_coverage where student_id='b1000000-0000-4000-8000-000000000003' and title='During pause'),0::bigint,'Resuming does not bill lessons during a completed enrollment pause');
insert into public.payments(student_id,amount,currency,description) values('b1000000-0000-4000-8000-000000000003',0.30,'AED','Fractional receipt');
select is((select count(*) from public.student_lesson_coverage where student_id='b1000000-0000-4000-8000-000000000003' and coverage_status='paid'),3::bigint,'Thirty cents fully pays three ten-cent lessons');
select is((select sum(amount_paid) from public.student_lesson_coverage where student_id='b1000000-0000-4000-8000-000000000003'),0.30::numeric,'Allocation has no floating point loss');
-- A full scholarship is deliberately free only when a positive standard price was configured.
update public.billing_accounts set discounted_lesson_price=0 where student_id='b1000000-0000-4000-8000-000000000003';
select is((select count(*) from public.student_lesson_coverage where student_id='b1000000-0000-4000-8000-000000000003' and coverage_status='unpaid'),0::bigint,'Explicit full discounts cover future unpaid lessons');
select * from finish();
rollback;
