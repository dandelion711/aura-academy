insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
('f9000000-0000-4000-8000-000000000001','course-notifications@example.invalid','{"role":"student"}','{"full_name":"Course notification student"}');
update public.profiles set status='active' where id='f9000000-0000-4000-8000-000000000001';

insert into public.notifications(recipient_id,kind,event_key,title,body,target,read_at,resolved_at) values
('f9000000-0000-4000-8000-000000000001','announcement','course-update/unread','Course updated','Old unread notice','{"view":"schedule"}',null,null),
('f9000000-0000-4000-8000-000000000001','announcement','course-update/read','Course updated','Old read notice','{"view":"schedule"}',now(),null),
('f9000000-0000-4000-8000-000000000001','announcement','course-update/resolved','Course updated','Old resolved notice','{"view":"schedule"}',null,now()),
('f9000000-0000-4000-8000-000000000001','announcement','announcement:keep','Course updated','Ordinary announcement with the same title','{"view":"announcements"}',null,null),
('f9000000-0000-4000-8000-000000000001','homework','homework:keep','Homework not completed','Keep homework','{"view":"assignments"}',null,null),
('f9000000-0000-4000-8000-000000000001','payment','payment:keep','Payment coverage ends soon','Keep payment','{"view":"billing"}',null,null),
('f9000000-0000-4000-8000-000000000001','monthly_report','report:keep','Your monthly report is ready','Keep report','{"view":"performance"}',null,null);

insert into private.course_platform_records(kind,id,data) values
('courses','notice-course','{"id":"notice-course","name":"Notice course","status":"active"}'),
('outbox','legacy-pending','{"id":"legacy-pending","courseId":"notice-course","status":"pending","attempts":2,"studentIds":["f9000000-0000-4000-8000-000000000001"],"teacherIds":[]}'),
('outbox','legacy-delivered','{"id":"legacy-delivered","courseId":"notice-course","status":"delivered","attempts":1}');
