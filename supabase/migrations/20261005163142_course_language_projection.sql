-- Persist an explicit course language in relational progress records.
-- Historical JSON courses without a language choice retain existing class metadata.
create or replace function private.sync_course_projection(p_state jsonb,p_actor uuid) returns void
language plpgsql security definer set search_path='' as $$
declare c jsonb; l jsonb; e jsonb; sub jsonb; a record; cid uuid; lid uuid; sid uuid; csid uuid; tid text; previous_flag text;
begin
  previous_flag:=current_setting('aura.course_projection',true);
  perform set_config('aura.course_projection','on',true);
  for c in select value from jsonb_array_elements(p_state->'courses') loop
    cid:=private.course_platform_uuid(c->>'id');
    if c ? 'languageCode' and not exists(select 1 from private.certificate_languages where code=c->>'languageCode') then
      raise exception 'Choose a course language from the language list';
    end if;
    insert into public.classes(id,course_platform_id,name,language,level,color,starts_on,ends_on,regular_ends_on,status,timezone,is_active)
    values(cid,c->>'id',c->>'name',coalesce((select name from private.certificate_languages where code=c->>'languageCode'),(select language from public.classes where id=cid),'English'),coalesce(c->>'level',''),coalesce(c->>'color','#6366f1'),(c->>'start')::date,(c->>'end')::date,(c->>'end')::date,(c->>'status')::public.cohort_status,c->>'timezone',c->>'status'='active')
    on conflict(id) do update set name=excluded.name,language=excluded.language,level=excluded.level,color=excluded.color,starts_on=excluded.starts_on,ends_on=excluded.ends_on,regular_ends_on=excluded.regular_ends_on,status=excluded.status,timezone=excluded.timezone,is_active=excluded.is_active;
    for sub in select value from jsonb_array_elements(c->'subjects') loop
      select id into sid from public.subjects where lower(name)=lower(sub->>'name');
      if sid is null then insert into public.subjects(name) values(sub->>'name') returning id into sid; end if;
      csid:=private.course_platform_uuid((c->>'id')||'/'||(sub->>'id'));
      insert into public.class_subjects(id,class_id,subject_id) values(csid,cid,sid) on conflict(id) do update set subject_id=excluded.subject_id;
    end loop;
  end loop;
  for e in select jsonb_build_object('courseId',value->>'courseId','studentId',value->>'studentId','from',min(value->>'from'),'until',case when bool_or(value->>'until' is null) then null else max(value->>'until') end)
    from jsonb_array_elements(p_state->'enrollments') group by value->>'courseId',value->>'studentId' loop
    cid:=private.course_platform_uuid(e->>'courseId');
    insert into public.class_enrollments(class_id,student_id,enrolled_at,status,left_at)
    values(cid,(e->>'studentId')::uuid,(e->>'from')::date,'active',(e->>'until')::date)
    on conflict(class_id,student_id) do update set enrolled_at=excluded.enrolled_at,left_at=excluded.left_at;
  end loop;
  for l in select value from jsonb_array_elements(p_state->'sessions') loop
    cid:=private.course_platform_uuid(l->>'courseId'); lid:=private.course_platform_uuid(l->>'id');
    csid:=private.course_platform_uuid((l->>'courseId')||'/'||(l->>'subjectId'));
    select s.name into tid from public.class_subjects cs join public.subjects s on s.id=cs.subject_id where cs.id=csid;
    insert into public.lessons(id,class_id,class_subject_id,title,starts_at,duration_minutes,status)
    values(lid,cid,csid,coalesce(tid,'Lesson'),(l->>'startsAt')::timestamptz,(l->>'minutes')::integer,(case l->>'status' when 'delivered' then 'completed' when 'cancelled' then 'cancelled' else 'scheduled' end)::public.lesson_status)
    on conflict(id) do update set class_subject_id=excluded.class_subject_id,title=excluded.title,starts_at=excluded.starts_at,duration_minutes=excluded.duration_minutes,status=excluded.status;
    for tid in select jsonb_array_elements_text(l->'teachers') loop
      insert into public.class_teachers(class_id,teacher_id) values(cid,tid::uuid) on conflict(class_id,teacher_id) do nothing;
      insert into public.teaching_assignments(id,class_subject_id,teacher_id,starts_on,ends_on,hourly_rate,currency)
      values(private.course_platform_uuid((l->>'courseId')||'/'||(l->>'subjectId')||'/'||tid),csid,tid::uuid,(l->>'date')::date,(l->>'date')::date,0,'USD')
      on conflict(id) do update set starts_on=least(teaching_assignments.starts_on,excluded.starts_on),ends_on=greatest(teaching_assignments.ends_on,excluded.ends_on);
      insert into public.lesson_teachers(lesson_id,teacher_id,teaching_assignment_id,rate_snapshot,currency)
      values(lid,tid::uuid,private.course_platform_uuid((l->>'courseId')||'/'||(l->>'subjectId')||'/'||tid),0,'USD') on conflict(lesson_id,teacher_id) do nothing;
    end loop;
    insert into public.lesson_homework(lesson_id,student_id)
    select lid,(enrollment_item->>'studentId')::uuid from jsonb_array_elements(p_state->'enrollments') enrollment_item
    where enrollment_item->>'courseId'=l->>'courseId' and l->>'date'>=enrollment_item->>'from' and (enrollment_item->>'until' is null or l->>'date'<enrollment_item->>'until')
      and not exists(select 1 from jsonb_array_elements(enrollment_item->'pauses') p where l->>'date'>=p->>'from' and (p->>'until' is null or l->>'date'<p->>'until'))
    on conflict(lesson_id,student_id) do nothing;
    for a in select key,value from jsonb_each(coalesce(l->'attendance','{}'::jsonb)) loop
      insert into public.attendance(lesson_id,student_id,status,marked_by) values(lid,a.key::uuid,(a.value->>'status')::public.attendance_status,p_actor)
      on conflict(lesson_id,student_id) do update set status=excluded.status,marked_by=excluded.marked_by,marked_at=now() where attendance.status is distinct from excluded.status;
    end loop;
  end loop;
  perform set_config('aura.course_projection',coalesce(previous_flag,''),true);
end $$;
-- Certificate issuance can prefill the language selected during cohort setup.
create or replace function private.certificate_directory() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor_role text:=private.certificate_role(); course_ids uuid[]; result jsonb;
begin
 if auth.uid() is null or actor_role is null then raise exception 'Active academy account required'; end if;
 select coalesce(array_agg(c.id),'{}'::uuid[]) into course_ids from public.classes c where c.status<>'draft' and (
 actor_role='admin' or (actor_role='teacher' and private.is_teacher_of_class(c.id)) or
 (actor_role='student' and exists(select 1 from public.class_enrollments e where e.class_id=c.id and e.student_id=auth.uid())));
 select jsonb_build_object(
 'courses',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'language',c.language,'language_code',(select r.data->>'languageCode' from private.course_platform_records r where r.kind='courses' and r.id=c.course_platform_id),'level',c.level,'status',c.status,'starts_on',c.starts_on,'ends_on',c.ends_on) order by c.name,c.id) from public.classes c where c.id=any(course_ids)),'[]'::jsonb),
 'enrollments',coalesce((select jsonb_agg(jsonb_build_object('class_id',e.class_id,'student_id',e.student_id) order by e.class_id,e.student_id) from public.class_enrollments e where e.class_id=any(course_ids) and (actor_role<>'student' or e.student_id=auth.uid())),'[]'::jsonb),
 'people',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'full_name',p.full_name) order by p.full_name,p.id) from public.profiles p where exists(select 1 from public.class_enrollments e where e.student_id=p.id and e.class_id=any(course_ids)) and (actor_role<>'student' or p.id=auth.uid())),'[]'::jsonb)
 ) into result; return result;
end $$;
