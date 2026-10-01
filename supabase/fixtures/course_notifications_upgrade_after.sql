begin;
select no_plan();
select is((select count(*) from public.notifications where event_key like 'course-update/%'),0::bigint,'Migration removes unread, read, and resolved course-update notices');
select is((select count(*) from public.notifications where recipient_id='f9000000-0000-4000-8000-000000000001'),4::bigint,'Migration preserves all other notification kinds and same-title announcements');
select is((select data->>'status' from private.course_platform_records where kind='outbox' and id='legacy-pending'),'superseded','Migration retires legacy pending jobs');
select is((select (data->>'attempts')::integer from private.course_platform_records where kind='outbox' and id='legacy-pending'),2,'Retiring a job preserves its attempts');
select is((select data->>'status' from private.course_platform_records where kind='outbox' and id='legacy-delivered'),'delivered','Migration preserves delivered job history');
insert into private.course_platform_records(kind,id,data) values
('outbox','stale-client-pending','{"id":"stale-client-pending","courseId":"notice-course","status":"pending","attempts":0,"studentIds":["f9000000-0000-4000-8000-000000000001"],"teacherIds":[]}');
select is(private.deliver_course_updates(),0,'Worker sends no notices for jobs queued by old clients');
select is((select count(*) from private.course_platform_records where kind='outbox' and data->>'status'='pending'),0::bigint,'Worker retires new legacy jobs');
select is(private.deliver_course_updates(),0,'Repeated worker runs are silent');
select is((select count(*) from public.notifications where recipient_id='f9000000-0000-4000-8000-000000000001'),4::bigint,'Worker never creates course-update notifications');
select ok(not has_function_privilege('authenticated','private.deliver_course_updates()','execute'),'Delivery entry point remains private');
select finish();
rollback;
