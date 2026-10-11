begin;
select no_plan();
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('bb100000-0000-4000-8000-000000000001','rounding-student@example.invalid',now(),'{"role":"student"}','{"full_name":"Rounding student"}');
insert into public.classes(id,name,level) values ('bb200000-0000-4000-8000-000000000001','Rounding cohort','B1');
insert into public.class_enrollments(class_id,student_id) values
('bb200000-0000-4000-8000-000000000001','bb100000-0000-4000-8000-000000000001');
select is((select discount_percent from public.cohort_student_billing where student_id='bb100000-0000-4000-8000-000000000001'),0::numeric,'A free cohort avoids division by zero');
update public.billing_accounts set default_lesson_price=100,discounted_lesson_price=89.6
where student_id='bb100000-0000-4000-8000-000000000001';
select is((select discount_percent from public.billing_accounts where student_id='bb100000-0000-4000-8000-000000000001'),10::numeric,'Legacy account rounds downward below the midpoint');
select is((select discount_percent from public.cohort_student_billing where student_id='bb100000-0000-4000-8000-000000000001'),10::numeric,'Cohort account rounds downward below the midpoint');
update public.billing_accounts set discounted_lesson_price=89.5
where student_id='bb100000-0000-4000-8000-000000000001';
select is((select discount_percent from public.billing_accounts where student_id='bb100000-0000-4000-8000-000000000001'),11::numeric,'Midpoints round to the nearest higher integer');
select is((select discounted_lesson_price from public.cohort_student_billing where student_id='bb100000-0000-4000-8000-000000000001'),89.5::numeric,'Rounding never changes the student price');
select throws_ok($$update public.billing_accounts set discount_percent=10 where student_id='bb100000-0000-4000-8000-000000000001'$$,'428C9','column "discount_percent" can only be updated to DEFAULT','Legacy percentages cannot be entered');
select throws_ok($$update public.cohort_student_billing set discount_percent=10 where student_id='bb100000-0000-4000-8000-000000000001'$$,'428C9','column "discount_percent" can only be updated to DEFAULT','Cohort percentages cannot be entered');
update public.billing_accounts set discounted_lesson_price=0
where student_id='bb100000-0000-4000-8000-000000000001';
select is((select discount_percent from public.cohort_student_billing where student_id='bb100000-0000-4000-8000-000000000001'),100::numeric,'Free student tuition shows 100 percent');
select * from finish();
rollback;
