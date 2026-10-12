-- Hosted permission verification. All scratch users, records, and links roll back.
begin;
do $$
declare t uuid; a uuid; owner_student uuid:=gen_random_uuid(); managed_student uuid:=gen_random_uuid();
  unrelated_student uuid:=gen_random_uuid(); course_id text:='__teacher_link_'||gen_random_uuid()::text;
  link_id uuid; denied boolean;
begin
  select id into t from public.profiles where role='teacher' and status='active' order by id limit 1;
  select id into a from public.profiles where role='admin' and status='active' order by id limit 1;
  if t is null or a is null then raise exception 'Active teacher and administrator are needed'; end if;
  insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
    (owner_student,owner_student||'@example.invalid','{"role":"student"}','{"full_name":"Teacher Created Scratch"}'),
    (managed_student,managed_student||'@example.invalid','{"role":"student"}','{"full_name":"Managed Scratch"}'),
    (unrelated_student,unrelated_student||'@example.invalid','{"role":"student"}','{"full_name":"Unrelated Scratch"}');
  update public.profiles set status='active' where id in (owner_student,managed_student,unrelated_student);
  insert into private.course_platform_records(kind,id,course_id,data) values
    ('courses',course_id,course_id,jsonb_build_object('id',course_id,'managerIds',jsonb_build_array(t))),
    ('enrollments',course_id||'/enrollment',course_id,jsonb_build_object('id',course_id||'/enrollment','courseId',course_id,'studentId',managed_student,'from',current_date::text,'until',null));
  denied:=false;
  begin perform public.issue_student_login_link(t,unrelated_student,repeat('1',64));
  exception when sqlstate '42501' then denied:=true; end;
  if not denied then raise exception 'Unrelated teacher link was allowed'; end if;
  perform public.record_teacher_created_student(t,owner_student);
  select (public.issue_student_login_link(t,owner_student,repeat('2',64))->>'id')::uuid into link_id;
  if link_id is null or not public.revoke_student_login_link(t,link_id) then
    raise exception 'Teacher-created student link/revoke failed'; end if;
  select (public.issue_student_login_link(t,managed_student,repeat('3',64))->>'id')::uuid into link_id;
  if link_id is null then raise exception 'Managed cohort link failed'; end if;
  denied:=false;
  begin perform public.issue_student_login_link(managed_student,managed_student,repeat('4',64));
  exception when sqlstate '42501' then denied:=true; end;
  if not denied then raise exception 'Student issued a link'; end if;
  update public.profiles set status='paused' where id=t;
  denied:=false;
  begin perform public.issue_student_login_link(t,owner_student,repeat('5',64));
  exception when sqlstate '42501' then denied:=true; end;
  if not denied then raise exception 'Paused teacher issued a link'; end if;
  if has_function_privilege('authenticated','public.record_teacher_created_student(uuid,uuid)','execute')
    or has_function_privilege('authenticated','public.issue_student_login_link(uuid,uuid,text)','execute')
    or has_function_privilege('authenticated','public.revoke_student_login_link(uuid,uuid)','execute')
  then raise exception 'Browser role can call a privileged account/link RPC'; end if;
end $$;
select 'teacher student-link permissions passed' as result;
rollback;
