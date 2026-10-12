-- A teacher creating a cohort receives an automatic management assignment.
-- Existing assignments may still be changed only by admins.
do $$
declare definition text;
  previous_guard text := $old$and coalesce(c->'managerIds','[]'::jsonb)<>'[]'::jsonb)$old$;
  automatic_guard text := $new$and coalesce(c->'managerIds','[]'::jsonb)<>jsonb_build_array(p_actor::text))$new$;
begin
  select pg_get_functiondef('public.course_platform_commit(uuid,bigint,jsonb)'::regprocedure) into definition;
  if strpos(definition,previous_guard)=0 then
    raise exception 'Course manager assignment guard changed; review migration';
  end if;
  execute replace(definition,previous_guard,automatic_guard);
end $$;

-- Restore the assignment for teacher-created cohorts already saved with the
-- previous permission rules. Invalidate previews if any assignments change.
do $$
declare changed integer;
begin
  perform 1 from private.course_platform_revision where singleton for update;
  update private.course_platform_records c
    set data=jsonb_set(c.data,'{managerIds}',coalesce(c.data->'managerIds','[]'::jsonb)||jsonb_build_array(p.id::text))
    from public.profiles p
    where c.kind='courses' and c.data->>'createdBy'=p.id::text and p.role='teacher'
      and not coalesce(c.data->'managerIds','[]'::jsonb) ? p.id::text;
  get diagnostics changed = row_count;
  if changed > 0 then
    update private.course_platform_revision set revision=revision+1 where singleton;
  end if;
end $$;
