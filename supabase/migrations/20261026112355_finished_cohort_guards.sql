-- Finished cohorts retain records and collection access, but cannot resume teaching implicitly.
create or replace function private.guard_finished_cohort() returns trigger
language plpgsql set search_path='' as $$
begin
  new.is_active := new.status::text = 'active';
  if new.status::text = 'finished' then
    if tg_op = 'UPDATE' and old.status::text = 'draft' then
      raise exception 'Publish this draft before marking it as finished';
    end if;
  end if;
  return new;
end $$;
create trigger guard_finished_cohort before insert or update of status, is_active on public.classes
for each row execute function private.guard_finished_cohort();

-- Check the final projection, after a single reviewed batch has resolved its lessons.
create or replace function private.check_finished_cohort_lessons() returns trigger
language plpgsql set search_path='' as $$
begin
  if exists(select 1 from public.lessons l join public.classes c on c.id=l.class_id
    where c.id=new.id and c.status::text='finished' and l.status<>'cancelled'
      and l.starts_at + make_interval(mins => l.duration_minutes) > now()) then
    raise exception 'Resolve upcoming or ongoing lessons before marking this cohort as finished';
  end if;
  return null;
end $$;
create constraint trigger check_finished_cohort_lessons after insert or update on public.classes
  deferrable initially deferred for each row execute function private.check_finished_cohort_lessons();

create or replace function private.guard_finished_cohort_lesson() returns trigger
language plpgsql set search_path='' as $$
begin
  -- Serialize scheduling against a concurrent finish/reopen of the same cohort.
  perform 1 from public.classes c where c.id=new.class_id for update;
  if new.status <> 'cancelled' and new.starts_at + make_interval(mins => new.duration_minutes) > now()
    and exists(select 1 from public.classes c where c.id = new.class_id and c.status::text = 'finished') then
    raise exception 'Reopen this finished cohort before adding students or scheduling lessons';
  end if;
  return new;
end $$;
create trigger guard_finished_cohort_lesson before insert or update of class_id, starts_at, duration_minutes, status on public.lessons
for each row execute function private.guard_finished_cohort_lesson();
revoke all on function private.guard_finished_cohort(), private.check_finished_cohort_lessons(), private.guard_finished_cohort_lesson() from public, anon, authenticated;

-- Preserve the existing field and assignment checks, including historical setup.
do $$
declare definition text;
  marker text := '  if c->>''status''=''archived'' then return false; end if;';
  receipt_marker text := 'and (coalesce(allowed,false) or (c->>''status''<>''draft'' and (';
begin
  select pg_get_functiondef('private.teacher_cohort_command_allowed(uuid,jsonb,jsonb)'::regprocedure) into definition;
  if strpos(definition, marker)=0 or strpos(definition, receipt_marker)=0 then
    raise exception 'Teacher command guard changed; review migration';
  end if;
  definition := replace(definition, marker,
    '  if c->>''status'' in (''finished'',''archived'') then return false; end if;');
  -- Teachers who taught the completed cohort can collect its remaining payments,
  -- even after their dated plan has ended. Unrelated teachers remain excluded.
  definition := replace(definition, receipt_marker, $guard$
    and (coalesce(allowed,false) or (c->>'status'='finished' and (
      exists(select 1 from private.course_platform_records r where r.kind in ('plans','sessions')
        and r.course_id=cid and r.data->'teachers' ? p_actor::text)))
      or (c->>'status'<>'draft' and ($guard$);
  execute definition;
end $$;
revoke all on function private.teacher_cohort_command_allowed(uuid,jsonb,jsonb) from public, anon, authenticated;

-- The legacy cancellation flow must also require reopening before extending teaching.
do $$
declare definition text;
  marker text := '  if c.status=''archived'' then raise exception ''Archived cohorts cannot be extended''; end if;';
begin
  select pg_get_functiondef('public.preview_lesson_cancellation(uuid,text)'::regprocedure) into definition;
  if strpos(definition, marker)=0 then raise exception 'Lesson cancellation guard changed; review migration'; end if;
  execute replace(definition, marker, marker || $guard$
  if c.status::text='finished' then raise exception 'Finished cohorts cannot be extended. Reopen the cohort first'; end if;$guard$);
end $$;
