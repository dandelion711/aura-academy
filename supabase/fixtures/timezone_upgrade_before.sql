insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
values ('ee100000-0000-4000-8000-000000000001','timezone-upgrade@example.invalid',now(),'{"role":"student"}','{"full_name":"Timezone student"}');
insert into public.classes(id,name,level,status)
values ('ee200000-0000-4000-8000-000000000001','Timezone cohort','B2','active');
insert into public.lessons(id,class_id,title,starts_at)
values ('ee500000-0000-4000-8000-000000000001','ee200000-0000-4000-8000-000000000001','Speaking','2026-10-06T00:30:00+04:00');
insert into public.notifications(id,recipient_id,kind,event_key,title,body,target,created_at,read_at)
values ('ee600000-0000-4000-8000-000000000001','ee100000-0000-4000-8000-000000000001','homework','timezone-upgrade','Homework not completed','Speaking · 06 Oct 2026',
  '{"view":"assignments","lesson":"ee500000-0000-4000-8000-000000000001","cohort":"ee200000-0000-4000-8000-000000000001"}',
  '2026-10-06T01:00:00Z','2026-10-06T02:00:00Z');
create temp table timezone_original_notifications as select * from public.notifications where event_key='timezone-upgrade';
