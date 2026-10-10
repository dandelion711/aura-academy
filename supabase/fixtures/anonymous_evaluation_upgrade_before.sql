insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('ea000000-0000-4000-8000-000000000001','anonymous-upgrade-student@example.invalid',now(),'{"role":"student"}','{"full_name":"Existing student"}'),
('ea000000-0000-4000-8000-000000000002','anonymous-upgrade-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Admin"}');
insert into public.classes(id,name,level,status) values('ea000000-0000-4000-8000-000000000003','Existing responses','B2','active');
insert into public.class_enrollments(class_id,student_id) values('ea000000-0000-4000-8000-000000000003','ea000000-0000-4000-8000-000000000001');
insert into public.course_assessments(class_id,student_id,midterm_score,final_score,final_evaluation_required) values('ea000000-0000-4000-8000-000000000003','ea000000-0000-4000-8000-000000000001',80,90,true);
-- Insert in reverse order to ensure the migration numbers by submission time.
insert into public.teacher_evaluations(class_id,student_id,component,attitude,content,methodology,results,liked,submitted_at) values
('ea000000-0000-4000-8000-000000000003','ea000000-0000-4000-8000-000000000001','final',20,19,38,20,'Final response','2025-10-18T10:00:00Z'),
('ea000000-0000-4000-8000-000000000003','ea000000-0000-4000-8000-000000000001','midterm',18,17,36,19,'Midterm response','2025-10-16T22:00:00Z');
