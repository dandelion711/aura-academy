begin;
select no_plan();
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('e1000000-0000-4000-8000-000000000001','eval-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Evaluation Admin"}'),
('e1000000-0000-4000-8000-000000000002','eval-student@example.invalid',now(),'{"role":"student"}','{"full_name":"Evaluation Student"}'),
('e1000000-0000-4000-8000-000000000003','eval-other@example.invalid',now(),'{"role":"student"}','{"full_name":"Other Evaluation Student"}'),
('e1000000-0000-4000-8000-000000000004','eval-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Evaluation Teacher"}'),
('e1000000-0000-4000-8000-000000000005','eval-other-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Other Evaluation Teacher"}');
insert into public.classes(id,name,level,status) values
('e2000000-0000-4000-8000-000000000001','Evaluation course','B2','active');
insert into public.class_enrollments(class_id,student_id) values
('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000002'),
('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000003');
insert into public.class_teachers(class_id,teacher_id) values
('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000004');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000004',true);
set local role authenticated;
insert into public.course_assessments(class_id,student_id) values
('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000002');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select public.register_web_push('e1000000-0000-4000-8000-000000000002','https://fcm.googleapis.com/fcm/send/evaluation',repeat('B',87),repeat('A',22),'en');
select is((select count(*) from public.notifications where kind='teacher_evaluation'),0::bigint,'No uploaded record means no evaluation notification');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000004',true);
update public.course_assessments set midterm_score=0,final_score=80;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.notifications where kind='teacher_evaluation'),1::bigint,'Recorded midterm sends one student notification');
select is((select count(*) from public.notifications where kind='exam'),1::bigint,'Unlocked recorded final sends one exam notification');
select ok((select target->>'exam'='final' and target->>'cohort'='e2000000-0000-4000-8000-000000000001' and target->>'course_name'='Evaluation course' and target->>'view'='performance' from public.notifications where kind='exam'),'Exam notification carries structured performance target');
select is((select target->>'evaluation' from public.notifications where kind='teacher_evaluation'),'midterm','Notification targets the matching exam form');
select is((select target->>'cohort' from public.notifications where kind='teacher_evaluation'),'e2000000-0000-4000-8000-000000000001','Notification targets the matching cohort');
select is((select target->>'view' from public.notifications where kind='teacher_evaluation'),'performance','Notification opens student performance');
select is((select count(*) from public.notifications where kind='teacher_evaluation' and read_at is null and resolved_at is null),1::bigint,'New evaluation notice contributes to the unread badge');
select public.mark_notifications_read((select id from public.notifications where kind='teacher_evaluation'));
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000004',true);
update public.course_assessments set midterm_score=55;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.notifications where kind='teacher_evaluation'),1::bigint,'Editing an uploaded result does not duplicate notices');
select is((select count(*) from public.notifications where kind='exam'),1::bigint,'Editing an unlocked exam does not duplicate exam notices');
select ok((select read_at is not null from public.notifications where kind='teacher_evaluation'),'Editing a score preserves read status');
reset role;
select is((select count(*) from private.web_push_jobs j join public.notifications n on n.id=j.notification_id where n.kind='teacher_evaluation'),1::bigint,'Required evaluation is queued for an opted-in device');
select is((select count(*) from private.web_push_jobs j join public.notifications n on n.id=j.notification_id where n.kind='exam'),1::bigint,'Unlocked exam result is queued for an opted-in device');
set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000003',true);
select is((select count(*) from public.notifications where kind='teacher_evaluation'),0::bigint,'Other students cannot read the evaluation notice');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000004',true);
update public.course_assessments set final_evaluation_required=true;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.notifications where kind='teacher_evaluation'),2::bigint,'Opting in a recorded final creates a separate notice');
select is((select count(*) from public.notifications where kind='exam' and resolved_at is null),0::bigint,'Locking final behind evaluation resolves the unlocked exam notice');
select public.submit_teacher_evaluation('e2000000-0000-4000-8000-000000000001','midterm',20,20,40,20);
select ok((select resolved_at is not null from public.notifications where kind='teacher_evaluation' and target->>'evaluation'='midterm'),'Midterm submission resolves its notice');
select ok((select resolved_at is null from public.notifications where kind='teacher_evaluation' and target->>'evaluation'='final'),'Midterm submission leaves final notice pending');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000004',true);
update public.course_assessments set final_evaluation_required=false;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.notifications where kind='teacher_evaluation' and resolved_at is null),0::bigint,'Disabling the requirement resolves the obsolete prompt');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000004',true);
update public.course_assessments set final_evaluation_required=true;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.notifications where kind='teacher_evaluation'),2::bigint,'Re-enabling a requirement reuses its existing notice');
select is((select count(*) from public.notifications where kind='teacher_evaluation' and read_at is null and resolved_at is null),1::bigint,'Reactivated final notice is unread');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000004',true);
update public.course_assessments set final_score=null,final_url='';
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.notifications where kind='teacher_evaluation' and resolved_at is null),0::bigint,'Removing the exam record resolves the request');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000004',true);
update public.course_assessments set final_url='https://example.invalid/final';
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.notifications where kind='teacher_evaluation' and resolved_at is null),1::bigint,'A link-only record can request evaluation');
select public.submit_teacher_evaluation('e2000000-0000-4000-8000-000000000001','final',20,20,40,20);
select is((select count(*) from public.notifications where kind='teacher_evaluation' and resolved_at is null),0::bigint,'Final submission resolves the final prompt');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000004',true);
update public.course_assessments set final_score=90;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.notifications where kind='teacher_evaluation' and resolved_at is null),0::bigint,'Editing results after completion does not ask again');
select * from finish();
rollback;
