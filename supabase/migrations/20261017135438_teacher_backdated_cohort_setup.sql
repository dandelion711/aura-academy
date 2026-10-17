-- Historical setup is limited to the atomic batch creating the teacher's cohort.
-- Keep all existing field, staffing, enrollment, and financial permission checks.
do $$
declare definition text;
  marker text := '  allowed:=fresh or coalesce(c->''managerIds'',''[]''::jsonb) ? p_actor::text;';
begin
  select pg_get_functiondef('private.teacher_cohort_command_allowed(uuid,jsonb,jsonb)'::regprocedure) into definition;
  if strpos(definition,marker)=0 then
    raise exception 'Teacher command guard changed; review migration';
  end if;
  execute replace(definition,marker,marker || $guard$
  if fresh and operation in ('plan.set','enrollment.set','tuition.set','rate.set')
    and d->'historical'='true'::jsonb then
    d:=d-'historical';
  end if;
$guard$);
end $$;
revoke all on function private.teacher_cohort_command_allowed(uuid,jsonb,jsonb) from public,anon,authenticated;
