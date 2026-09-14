begin;
select plan(13);

insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('e1000000-0000-4000-8000-000000000001','currency-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Currency admin"}'),
('e1000000-0000-4000-8000-000000000002','currency-student@example.invalid',now(),'{"role":"student"}','{"full_name":"Currency student"}');
insert into public.classes(id,name,level,starts_on,ends_on) values
('e2000000-0000-4000-8000-000000000001','Currency cohort','A1','2025-01-01','2099-12-31');

select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select public.set_class_student_membership(
  'e2000000-0000-4000-8000-000000000001',
  'e1000000-0000-4000-8000-000000000002',
  true
);
select public.save_cohort_student_billing(
  'e2000000-0000-4000-8000-000000000001',
  'e1000000-0000-4000-8000-000000000002',
  5,5,'USD'
);

reset role;
insert into public.lessons(id,class_id,title,starts_at,duration_minutes) values
('e3000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000001','Historical lesson','2025-01-10 12:00Z',60),
('e3000000-0000-4000-8000-000000000002','e2000000-0000-4000-8000-000000000001','Future lesson 1','2099-01-10 12:00Z',60),
('e3000000-0000-4000-8000-000000000003','e2000000-0000-4000-8000-000000000001','Future lesson 2','2099-01-17 12:00Z',60),
('e3000000-0000-4000-8000-000000000004','e2000000-0000-4000-8000-000000000001','Future lesson 3','2099-01-24 12:00Z',60),
('e3000000-0000-4000-8000-000000000005','e2000000-0000-4000-8000-000000000001','Future lesson 4','2099-01-31 12:00Z',60);
set local role authenticated;

-- A second refresh locks the historical snapshot created by the lesson trigger.
select public.save_cohort_student_billing(
  'e2000000-0000-4000-8000-000000000001',
  'e1000000-0000-4000-8000-000000000002',
  5,5,'USD'
);
select is(
  (select price_locked from public.student_lesson_charges where lesson_id='e3000000-0000-4000-8000-000000000001'),
  true,
  'Historical lesson price is locked before the currency change'
);

select public.save_cohort_student_billing(
  'e2000000-0000-4000-8000-000000000001',
  'e1000000-0000-4000-8000-000000000002',
  5,5,'EUR'
);
select ok(true,'Currency can change when only historical lesson snapshots exist');
select is(
  (select currency from public.cohort_student_billing where student_id='e1000000-0000-4000-8000-000000000002'),
  'EUR',
  'Cohort billing stores the new currency'
);
select is(
  (select currency from public.student_lesson_charges where lesson_id='e3000000-0000-4000-8000-000000000001'),
  'USD',
  'Historical lesson keeps its original currency'
);
select is(
  (select currency from public.student_lesson_charges where lesson_id='e3000000-0000-4000-8000-000000000002'),
  'EUR',
  'Future unlocked lesson adopts the new currency'
);

insert into public.payments(student_id,class_id,amount,currency,description) values
('e1000000-0000-4000-8000-000000000002','e2000000-0000-4000-8000-000000000001',5,'EUR','EUR receipt');
select public.save_scoped_cohort_student_billing(
  'e2000000-0000-4000-8000-000000000001',
  'e1000000-0000-4000-8000-000000000002',
  5,5,'USD','future',null
);
select ok(true,'Future-only currency change is allowed after a payment');
select is((select currency from public.payments where description='EUR receipt'),'EUR','Future-only change preserves the receipt currency');
select is((select count(*) from public.student_lesson_charges where starts_at>'2090-01-01' and currency='EUR'),1::bigint,'Funded future lesson retains the receipt currency');
select is((select count(*) from public.student_lesson_charges where starts_at>'2090-01-01' and currency='USD'),3::bigint,'Remaining future lessons adopt the new currency');

select public.save_scoped_cohort_student_billing(
  'e2000000-0000-4000-8000-000000000001',
  'e1000000-0000-4000-8000-000000000002',
  5,5,'GBP','next_lessons',2
);
select is((select currency from public.cohort_student_billing),'GBP','Next-lessons change sets the ongoing billing currency');
select is((select count(*) from public.student_lesson_charges where starts_at>'2090-01-01' and currency='GBP'),2::bigint,'Next-lessons change updates the requested number');
select is((select count(*) from public.student_lesson_charges where starts_at>'2090-01-01' and currency='USD'),1::bigint,'Next-lessons change preserves later unlocked snapshots');
select is((select currency from public.payments where description='EUR receipt'),'EUR','Next-lessons change preserves the payment audit trail');

select * from finish();
rollback;
