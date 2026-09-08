-- Seed the old schema before applying the new migration, in an isolated database.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
values ('e1000000-0000-4000-8000-000000000001','upgrade-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Upgrade admin"}');
insert into public.classes(id,name,level,starts_on,ends_on)
values ('e2000000-0000-4000-8000-000000000001','Upgrade cohort','B2','2020-08-03','2020-08-31');
insert into public.subjects(id,name) values ('e3000000-0000-4000-8000-000000000001','Upgrade subject');
insert into public.class_subjects(id,class_id,subject_id)
values ('e4000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001');
insert into public.subject_schedule_slots(id,class_id,class_subject_id,day_of_week,starts_at,duration_minutes,timezone)
values ('e6000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000001',1,'17:00',60,'Asia/Dubai');
update public.lessons set status='completed' where starts_at='2020-08-03T13:00:00Z';
update public.lessons set status='cancelled' where starts_at='2020-08-10T13:00:00Z';
insert into public.lessons(class_id,class_subject_id,subject_schedule_slot_id,title,starts_at,duration_minutes,status)
values ('e2000000-0000-4000-8000-000000000001','e4000000-0000-4000-8000-000000000001','e6000000-0000-4000-8000-000000000001','Unresolved extra occurrence','2020-08-03T15:00:00Z',60,'completed');
create temporary table upgrade_before as select id,starts_at,status from public.lessons;
