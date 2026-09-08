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

insert into public.classes(id,name,level) values ('b2000000-0000-4000-8000-000000000002','Other billing cohort','B2');
insert into public.class_enrollments(class_id,student_id,enrolled_at) values
 ('b2000000-0000-4000-8000-000000000002','b1000000-0000-4000-8000-000000000002','2099-01-01'),
 ('b2000000-0000-4000-8000-000000000002','b1000000-0000-4000-8000-000000000003','2099-01-01');
update public.billing_accounts set default_lesson_price=100,discounted_lesson_price=80,currency='AED';
insert into public.payments(id,student_id,amount,currency,description) values
 ('b4000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000002',100,'AED','Ambiguous old receipt'),
 ('b4000000-0000-4000-8000-000000000002','b1000000-0000-4000-8000-000000000003',160,'AED','Single cohort receipt');
update public.billing_accounts set default_lesson_price=150,discounted_lesson_price=120 where student_id='b1000000-0000-4000-8000-000000000002';
create table private.cohort_billing_upgrade_snapshot as select lesson_id,student_id,lesson_price,currency from public.student_lesson_charges;
