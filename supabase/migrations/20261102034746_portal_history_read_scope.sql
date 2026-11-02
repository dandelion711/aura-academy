-- Current portal reads exclude historical detail without changing ownership,
-- RLS, canonical records, financial calculations, or the existing history API.
create function public.staff_homework_history(p_include_history boolean)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.profiles where id = (select auth.uid())
      and status = 'active' and role in ('admin', 'teacher')
  ) then
    raise exception 'An active staff account is required' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(to_jsonb(h) order by h.starts_at desc, h.lesson_id, h.student_id)
    from (
      select homework.lesson_id,homework.class_id,homework.class_name,homework.class_subject_id,
        homework.subject_name,homework.starts_at,homework.student_id,homework.student_name,homework.status
      from public.lesson_homework_register homework
      join public.classes cohort on cohort.id = homework.class_id
      where p_include_history or cohort.status not in ('finished', 'archived')
    ) h), '[]'::jsonb);
end;
$$;
revoke all on function public.staff_homework_history(boolean) from public, anon, authenticated;
grant execute on function public.staff_homework_history(boolean) to authenticated;

-- Reuse the authoritative exam API's profile/membership/invitation checks.
-- Overview readers receive current rooms, never old sessions or diagnostic logs.
do $install_optional_exam_read$
begin
  if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='live_exam_api') then
    execute $exam_read_ddl$create function public.portal_live_exam_list(p_include_history boolean default false)
returns jsonb language sql security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(case when p_include_history then item
    else item || jsonb_build_object('events', '[]'::jsonb) end order by item->>'startsAt'), '[]'::jsonb)
  from jsonb_array_elements(public.live_exam_api('list')) item
  where p_include_history or item->>'status' in ('scheduled', 'open');
$$;$exam_read_ddl$;
    execute 'revoke all on function public.portal_live_exam_list(boolean) from public,anon,authenticated';
    execute 'grant execute on function public.portal_live_exam_list(boolean) to authenticated';
  end if;
end;
$install_optional_exam_read$;


-- Historical names remain discoverable, including cohorts represented only by
-- legacy reports or credentials. No report snapshots or evidence URLs are sent.
create function public.portal_student_history_directory(p_student uuid)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and status = 'active'
    and (id = p_student or role in ('admin','teacher'))) then
    raise exception 'An active authorized account is required' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(to_jsonb(headers) order by headers.name,headers.id) from (
    select distinct on (id) id,name,level,status from (
      select c.id,c.name,c.level,c.status::text as status,1 as priority from public.classes c
      where exists (select 1 from public.class_enrollments e where e.class_id=c.id and e.student_id=p_student)
      union all
      select r.class_id,coalesce(r.class_name,'Class'),'','finished',2
        from public.cohort_report_versions r where r.student_id=p_student and r.class_id is not null
      union all
      select c.class_id,coalesce(cohort.name,'Class'),'','finished',3
        from public.certificates c left join public.classes cohort on cohort.id=c.class_id
        where c.student_id=p_student and c.class_id is not null
    ) available order by id,priority
  ) headers), '[]'::jsonb);
end;
$$;
revoke all on function public.portal_student_history_directory(uuid) from public,anon,authenticated;
grant execute on function public.portal_student_history_directory(uuid) to authenticated;

-- Reuse the existing assessment gates (including teacher-evaluation locks).
-- Filtering happens on the server, so selecting one old cohort does not load
-- the private scores/evidence of every other historical cohort in the browser.
create function public.portal_course_assessments(p_class_ids uuid[], p_preview_student uuid default null)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare page jsonb; result jsonb := '[]'::jsonb; part jsonb; position integer := 0;
begin
  loop
    page := case when p_preview_student is null then public.student_course_assessments(position)
      else public.staff_course_assessments(position) end;
    page := coalesce(page, '[]'::jsonb);
    select coalesce(jsonb_agg(item), '[]'::jsonb) into part
      from jsonb_array_elements(page) item where (item->>'class_id')::uuid=any(p_class_ids)
        and (p_preview_student is null or item->>'student_id'=p_preview_student::text);
    result := result || part;
    exit when jsonb_array_length(page)<500;
    position := position+500;
  end loop;
  return result;
end;
$$;
revoke all on function public.portal_course_assessments(uuid[],uuid) from public,anon,authenticated;
grant execute on function public.portal_course_assessments(uuid[],uuid) to authenticated;
