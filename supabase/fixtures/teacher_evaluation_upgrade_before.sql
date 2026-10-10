insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('e9000000-0000-4000-8000-000000000001','eval-upgrade@example.invalid',now(),'{"role":"student"}','{"full_name":"Evaluation Upgrade"}');
insert into public.classes(id,name,level,status) values
('e9000000-0000-4000-8000-000000000002','Already uploaded','B2','active'),
('e9000000-0000-4000-8000-000000000003','Not uploaded','B2','active');
insert into public.class_enrollments(class_id,student_id) values
('e9000000-0000-4000-8000-000000000002','e9000000-0000-4000-8000-000000000001'),
('e9000000-0000-4000-8000-000000000003','e9000000-0000-4000-8000-000000000001');
insert into public.course_assessments(class_id,student_id,midterm_score,midterm_url,performance_score) values
('e9000000-0000-4000-8000-000000000002','e9000000-0000-4000-8000-000000000001',0,'https://example.invalid/existing',80),
('e9000000-0000-4000-8000-000000000003','e9000000-0000-4000-8000-000000000001',null,'',80);
