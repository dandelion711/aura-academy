-- A slot is a stable weekly series. Dated changes overlay its initial plan;
-- a bounded change expires automatically, revealing the previous plan again.
alter table public.subject_schedule_slots
  add column effective_from date,
  add column effective_until date,
  add column repeat_weeks integer not null default 1 check (repeat_weeks between 1 and 8);
update public.subject_schedule_slots s set effective_from = coalesce(
  (select min((l.starts_at at time zone s.timezone)::date) from public.lessons l where l.subject_schedule_slot_id=s.id),
  (select starts_on from public.classes where id=s.class_id),
  (now() at time zone s.timezone)::date);
alter table public.subject_schedule_slots alter column effective_from set not null,
  alter column effective_from set default ((now() at time zone 'Asia/Dubai')::date),
  add check (effective_until is null or effective_until > effective_from);

create table public.schedule_changes (
  id uuid primary key,
  revision bigint generated always as identity unique,
  slot_id uuid not null references public.subject_schedule_slots(id) on delete restrict,
  effective_from date not null,
  effective_until date,
  settings jsonb not null,
  reason text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (effective_until is null or effective_until > effective_from)
);
create index schedule_changes_slot_revision_idx on public.schedule_changes(slot_id,revision desc);
create index schedule_changes_author_idx on public.schedule_changes(created_by);
alter table public.schedule_changes enable row level security;
grant select on public.schedule_changes to authenticated;
create policy schedule_changes_read on public.schedule_changes for select to authenticated
using (exists (select 1 from public.subject_schedule_slots s where s.id=slot_id));
revoke insert, update, delete on public.subject_schedule_slots from authenticated;
create table private.schedule_change_audit (
  request_id uuid primary key references public.schedule_changes(id) on delete restrict,
  preview jsonb not null,
  teacher_snapshots jsonb not null
);
alter table private.schedule_change_audit enable row level security;
revoke all on private.schedule_change_audit from public,anon,authenticated;
do $$ declare c record; begin
  for c in select conname from pg_catalog.pg_constraint where conrelid='public.subject_schedule_slots'::regclass
    and pg_get_constraintdef(oid)='UNIQUE (class_subject_id, day_of_week, starts_at)' loop
    execute format('alter table public.subject_schedule_slots drop constraint %I',c.conname);
  end loop;
end $$;


alter table public.lessons add column occurrence_on date,
  add column schedule_previous_status public.lesson_status,
  add column schedule_override boolean not null default false;
-- Do not merge or delete questionable historical duplicates during migration.
with ranked as (
  select l.id, (l.starts_at at time zone s.timezone)::date as occurrence_on,
    row_number() over (partition by s.id,(l.starts_at at time zone s.timezone)::date order by l.starts_at,l.id) as n
  from public.lessons l join public.subject_schedule_slots s on s.id=l.subject_schedule_slot_id
)
update public.lessons l set occurrence_on=case when r.n=1 then r.occurrence_on end,
  schedule_override = r.n>1 or (l.status='cancelled' and not l.excluded_by_schedule)
from ranked r where r.id=l.id;
update public.lessons set schedule_previous_status='scheduled' where excluded_by_schedule;
create unique index lessons_slot_occurrence_idx on public.lessons(subject_schedule_slot_id,occurrence_on)
where subject_schedule_slot_id is not null and occurrence_on is not null;

-- Guard destructive legacy clients as well as the new UI.
create or replace function private.remove_future_lessons_for_subject_schedule_slot() returns trigger
language plpgsql set search_path='' as $$
begin raise exception 'End or pause the weekly lesson with a dated schedule change instead of deleting it'; end $$;

create function private.schedule_settings(s public.subject_schedule_slots) returns jsonb
language sql immutable set search_path='' as $$
select jsonb_build_object('starts_at',s.starts_at,'duration_minutes',s.duration_minutes,
  'timezone',s.timezone,'teaching_assignment_id',s.teaching_assignment_id,
  'repeat_weeks',s.repeat_weeks,'day_of_week',s.day_of_week,'paused',false)
$$;

-- This read-only planner also accepts a proposed change. The exact same plan is
-- used by preview, save, cohort boundary reconciliation, and horizon renewal.
create function private.plan_schedule(p_slot uuid,p_change jsonb default null)
returns table (occurrence_on date,lesson_id uuid,starts_at timestamptz,duration_minutes integer,
  teaching_assignment_id uuid,action text,old_starts_at timestamptz,old_status public.lesson_status,
  old_duration_minutes integer,old_teaching_assignment_id uuid)
language sql stable set search_path='' as $$
with slot as (
  select s.* from public.subject_schedule_slots s where s.id=p_slot
  union all
  select (jsonb_populate_record(null::public.subject_schedule_slots,
    p_change || jsonb_build_object('id',p_slot,'starts_at',p_change->>'starts_at',
      'timezone',coalesce(p_change->>'timezone','Asia/Dubai'),'repeat_weeks',coalesce((p_change->>'repeat_weeks')::int,1)))).*
  where p_change->>'kind'='create' and not exists(select 1 from public.subject_schedule_slots where id=p_slot)
), bounds as (
  select s.*,c.starts_on as cohort_starts_on,c.ends_on as cohort_ends_on,greatest(c.starts_on,least(s.effective_from,
      (select min(ch.effective_from) from public.schedule_changes ch where ch.slot_id=s.id),
      case when p_change->>'kind'='change' then (p_change->>'effective_from')::date end)) as first_day,
    coalesce(c.ends_on,greatest(s.effective_from,c.starts_on,(now() at time zone s.timezone)::date)+90) as last_day
  from slot s join public.classes c on c.id=s.class_id
), dates as (
  select s.*,s.first_day+d.n as day from bounds s
  cross join lateral generate_series(0,s.last_day-s.first_day) d(n)
  where extract(dow from s.first_day+d.n)=s.day_of_week
), configured as (
  select d.*,coalesce(v.settings,jsonb_build_object('starts_at',d.starts_at,'duration_minutes',d.duration_minutes,'timezone',d.timezone,'teaching_assignment_id',d.teaching_assignment_id,'repeat_weeks',d.repeat_weeks,'day_of_week',d.day_of_week,'paused',coalesce(d.day>=d.effective_until,false))) as cfg
  from (select b.id,b.class_id,b.class_subject_id,b.teaching_assignment_id,b.day_of_week,b.starts_at,
    b.duration_minutes,b.timezone,b.created_at,b.effective_from,b.effective_until,b.repeat_weeks,
    b.day,b.cohort_starts_on,b.cohort_ends_on from dates b) d
  left join lateral (
    select x.settings from (
      select ch.settings,ch.revision,ch.effective_from,ch.effective_until
      from public.schedule_changes ch where ch.slot_id=d.id and ch.settings->>'kind' is distinct from 'exception'
      union all select p_change,9223372036854775807::bigint,(p_change->>'effective_from')::date,
        nullif(p_change->>'effective_until','')::date
      where p_change is not null and p_change->>'kind'='change'
    ) x where d.day>=x.effective_from and (x.effective_until is null or d.day<x.effective_until)
    order by x.revision desc limit 1
  ) v on true
), desired as (
  select d.day as occurrence_on, (d.day+((coalesce((d.cfg->>'day_of_week')::int,d.day_of_week)+6)%7-(d.day_of_week+6)%7)+(d.cfg->>'starts_at')::time) at time zone (d.cfg->>'timezone') as starts_at,
    (d.cfg->>'duration_minutes')::int as duration_minutes,
    case when a.id is not null and (d.day+((coalesce((d.cfg->>'day_of_week')::int,d.day_of_week)+6)%7-(d.day_of_week+6)%7))>=a.starts_on and (a.ends_on is null or (d.day+((coalesce((d.cfg->>'day_of_week')::int,d.day_of_week)+6)%7-(d.day_of_week+6)%7))<=a.ends_on)
      and (a.status='active' or (a.ends_on is not null and d.day<(now() at time zone (d.cfg->>'timezone'))::date)) then a.id end as teaching_assignment_id
  from configured d left join public.teaching_assignments a on a.id=nullif(d.cfg->>'teaching_assignment_id','')::uuid
  where not coalesce((d.cfg->>'paused')::boolean,false)
    and d.day+((coalesce((d.cfg->>'day_of_week')::int,d.day_of_week)+6)%7-(d.day_of_week+6)%7)
      between coalesce(d.cohort_starts_on,'-infinity'::date) and coalesce(d.cohort_ends_on,'infinity'::date)
    and ((d.day-d.effective_from)/7)%coalesce((d.cfg->>'repeat_weeks')::int,1)=0
), compared as (
  select coalesce(d.occurrence_on,l.occurrence_on) as occurrence_on,l.id as lesson_id,
    d.starts_at,d.duration_minutes,d.teaching_assignment_id,l.starts_at as old_starts_at,l.status as old_status,l.duration_minutes as old_duration_minutes,
    l.teaching_assignment_id as old_teaching_assignment_id,
    case when l.schedule_override or (l.status='completed' and not coalesce((p_change->>'historical')::boolean,false)) then 'protected'
      when l.id is null then 'add'
      when d.occurrence_on is null and l.status<>'cancelled' then 'cancel'
      when d.occurrence_on is null then 'unchanged'
      when l.status='cancelled' and not l.excluded_by_schedule then 'protected'
      when l.excluded_by_schedule then 'restore'
      when (l.starts_at,l.duration_minutes,l.teaching_assignment_id) is distinct from
        (d.starts_at,d.duration_minutes,d.teaching_assignment_id) then 'change'
      else 'unchanged' end as action
  from desired d full join (select * from public.lessons where subject_schedule_slot_id=p_slot and occurrence_on is not null) l
    on d.occurrence_on=l.occurrence_on
)
select c.occurrence_on,c.lesson_id,c.starts_at,c.duration_minutes,c.teaching_assignment_id,c.action,c.old_starts_at,c.old_status,c.old_duration_minutes,c.old_teaching_assignment_id
from compared c
where (coalesce(c.old_starts_at,c.starts_at)>now()
  or (coalesce((p_change->>'historical')::boolean,false)
    and c.occurrence_on >= (p_change->>'effective_from')::date
    and (nullif(p_change->>'effective_until','') is null or c.occurrence_on<(p_change->>'effective_until')::date)))
$$;

create function private.validate_schedule_change(p_slot uuid,p_change jsonb) returns void
language plpgsql set search_path='' as $$
declare s public.subject_schedule_slots; a public.teaching_assignments; zone text; first_day date; last_day date;
begin
  if private.current_user_role() is distinct from 'admin' then raise exception 'Only administrators can change schedules'; end if;
  if p_change is null or p_change->>'kind' not in ('create','change','exception') or p_change->>'kind' is null then
    raise exception 'Choose a schedule change type'; end if;
  select * into s from public.subject_schedule_slots where id=p_slot;
  if p_change->>'kind'='create' then
    if found then raise exception 'This weekly lesson already exists'; end if;
    if not exists(select 1 from public.class_subjects where id=(p_change->>'class_subject_id')::uuid
      and class_id=(p_change->>'class_id')::uuid and status='active') then raise exception 'Choose an active cohort subject'; end if;
    if (p_change->>'day_of_week')::int not between 0 and 6 or p_change->>'day_of_week' is null then raise exception 'Choose a weekday'; end if;
  elsif not found then raise exception 'Weekly lesson not found'; end if;
  zone:=p_change->>'timezone';
  if zone is null or not exists(select 1 from pg_catalog.pg_timezone_names where name=zone) then raise exception 'Choose a valid timezone'; end if;
  first_day:=(p_change->>'effective_from')::date;
  last_day:=nullif(p_change->>'effective_until','')::date;
  if first_day is null or not isfinite(first_day) or (last_day is not null and (not isfinite(last_day) or last_day<=first_day)) then
    raise exception 'Choose a valid beginning date and an ending date on or after it'; end if;
  if length(btrim(coalesce(p_change->>'reason','')))=0 then raise exception 'Enter a reason for this schedule change'; end if;
  if first_day<(now() at time zone zone)::date and not coalesce((p_change->>'historical')::boolean,false) then
    raise exception 'Review and confirm this historical correction'; end if;
  if (p_change->>'starts_at')::time is null or (p_change->>'duration_minutes')::int is null
    or (p_change->>'duration_minutes')::int not between 15 and 480
    or coalesce((p_change->>'repeat_weeks')::int,0) not between 1 and 8 or coalesce((p_change->>'day_of_week')::int,-1) not between 0 and 6 then raise exception 'Choose a valid time, duration and repeat interval'; end if;
  if nullif(p_change->>'teaching_assignment_id','') is not null then
    select * into a from public.teaching_assignments where id=(p_change->>'teaching_assignment_id')::uuid;
    if not found or a.class_subject_id is distinct from coalesce(s.class_subject_id,(p_change->>'class_subject_id')::uuid) then
      raise exception 'Choose a teacher assigned to this subject'; end if;
    if a.status<>'active' and not coalesce((p_change->>'historical')::boolean,false) and not coalesce((p_change->>'paused')::boolean,false) then raise exception 'Choose an active teacher assignment'; end if;
  end if;
  if p_change->>'kind'='exception' then
    if not exists(select 1 from public.lessons where id=(p_change->>'lesson_id')::uuid and subject_schedule_slot_id=p_slot
      and occurrence_on=first_day) then raise exception 'Choose an occurrence of this weekly lesson'; end if;
    if (p_change->>'new_starts_at')::timestamptz is null then raise exception 'Choose the lesson date and time'; end if;
    if (p_change->>'new_starts_at')::timestamptz<=now() and not coalesce((p_change->>'historical')::boolean,false) then
      raise exception 'Review and confirm this historical correction'; end if;
  end if;
end $$;

create function private.apply_schedule_plan(p_slot uuid,p_change jsonb default null) returns void
language plpgsql set search_path='' as $$
declare s public.subject_schedule_slots;
begin
  select * into s from public.subject_schedule_slots where id=p_slot;
  update public.lessons l set
    starts_at=coalesce(p.starts_at,l.starts_at),duration_minutes=coalesce(p.duration_minutes,l.duration_minutes),
    teaching_assignment_id=case when p.action='cancel' then l.teaching_assignment_id else p.teaching_assignment_id end,
    status=case when p.action='cancel' then 'cancelled'::public.lesson_status
      when p.action='restore' then coalesce(l.schedule_previous_status,'scheduled'::public.lesson_status) else l.status end,
    schedule_previous_status=case when p.action='cancel' then l.status when p.action='restore' then null else l.schedule_previous_status end,
    excluded_by_schedule=p.action='cancel'
  from private.plan_schedule(p_slot,p_change) p
  where l.id=p.lesson_id and p.action in ('cancel','restore','change');
  insert into public.lessons(class_id,class_subject_id,subject_schedule_slot_id,occurrence_on,
    teaching_assignment_id,title,starts_at,duration_minutes,status)
  select s.class_id,s.class_subject_id,s.id,p.occurrence_on,p.teaching_assignment_id,sub.name,
    p.starts_at,p.duration_minutes,'scheduled'
  from private.plan_schedule(p_slot,p_change) p
  join public.class_subjects cs on cs.id=s.class_subject_id join public.subjects sub on sub.id=cs.subject_id
  where p.action='add'
  on conflict (subject_schedule_slot_id,occurrence_on) where subject_schedule_slot_id is not null and occurrence_on is not null do nothing;
end $$;

create or replace function private.sync_cohort_schedule(p_cohort uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare s uuid;
begin
  perform 1 from public.classes where id=p_cohort for update;
  for s in select id from public.subject_schedule_slots where class_id=p_cohort order by id loop
    perform private.apply_schedule_plan(s);
  end loop;
end $$;

create or replace function private.generate_lessons_for_subject_schedule_slot() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.classes where id=new.class_id for update;
  perform private.apply_schedule_plan(new.id); return new;
end $$;

-- A time-only correction must not refresh the teacher's agreed rate snapshot.
drop trigger populate_lesson_dependents_after_insert on public.lessons;
create trigger populate_lesson_dependents_after_insert after insert on public.lessons
for each row execute function private.populate_lesson_dependents();
create trigger populate_lesson_dependents_after_assignment_change after update of teaching_assignment_id on public.lessons
for each row when (old.teaching_assignment_id is distinct from new.teaching_assignment_id)
execute function private.populate_lesson_dependents();

create function private.reconcile_replaced_lesson_teacher() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  -- Remove only the outgoing generated assignment; retain explicit co-teachers.
  delete from public.lesson_teachers where lesson_id=new.id and teaching_assignment_id=old.teaching_assignment_id
    and old.teaching_assignment_id is distinct from new.teaching_assignment_id;
  return new;
end $$;
create trigger a_reconcile_replaced_lesson_teacher after update of teaching_assignment_id on public.lessons
for each row when (old.teaching_assignment_id is distinct from new.teaching_assignment_id)
execute function private.reconcile_replaced_lesson_teacher();

-- Membership/assignment changes must also reconcile future teacher coverage.
create function private.reconcile_assignment_schedule() returns trigger
language plpgsql security definer set search_path='' as $$
declare cohort uuid;
begin
  select class_id into cohort from public.class_subjects where id=new.class_subject_id;
  perform private.sync_cohort_schedule(cohort); return new;
end $$;
create trigger reconcile_assignment_schedule after update of status,starts_on,ends_on on public.teaching_assignments
for each row execute function private.reconcile_assignment_schedule();

create function private.schedule_preview(p_slot uuid,p_change jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare rows jsonb; impacts jsonb; warnings jsonb; revision bigint;
begin
  perform private.validate_schedule_change(p_slot,p_change);
  if p_change->>'kind'='exception' then
    select jsonb_agg(jsonb_build_object('occurrence_on',l.occurrence_on,'lesson_id',l.id,
      'starts_at',p_change->>'new_starts_at','duration_minutes',(p_change->>'duration_minutes')::int,
      'teaching_assignment_id',nullif(p_change->>'teaching_assignment_id','')::uuid,
      'action',case when (p_change->>'paused')::boolean then 'cancel' else 'change' end,
      'old_starts_at',l.starts_at,'old_status',l.status,'old_duration_minutes',l.duration_minutes,
      'old_teaching_assignment_id',l.teaching_assignment_id)) into rows
    from public.lessons l where id=(p_change->>'lesson_id')::uuid;
  else
    select coalesce(jsonb_agg(to_jsonb(p) order by occurrence_on),'[]') into rows from private.plan_schedule(p_slot,p_change) p
    where action not in ('unchanged','protected');
  end if;

  if not coalesce((p_change->>'historical')::boolean,false) and exists(
    select 1 from jsonb_array_elements(rows) r where r->>'action'<>'cancel' and (r->>'starts_at')::timestamptz<=now()
  ) then raise exception 'Review and confirm this historical correction'; end if;
  if p_change->>'kind'<>'exception' and exists (
    select 1 from jsonb_array_elements(rows) r where r->>'action'<>'cancel'
      and (r->>'occurrence_on')::date >= (p_change->>'effective_from')::date
      and (nullif(p_change->>'effective_until','') is null or (r->>'occurrence_on')::date<(p_change->>'effective_until')::date)
      and (((r->>'starts_at')::timestamptz at time zone (p_change->>'timezone'))::time<>(p_change->>'starts_at')::time
        or exists(select 1 from generate_series(-120,120,30) offset_minutes where offset_minutes<>0
          and (((r->>'starts_at')::timestamptz+make_interval(mins=>offset_minutes)) at time zone (p_change->>'timezone'))
            = ((r->>'starts_at')::timestamptz at time zone (p_change->>'timezone'))))
  ) then raise exception 'This time is ambiguous or does not exist during a clock change. Choose another time or a dated exception'; end if;
  -- Report existing financial exposure, never claim this is an allocation forecast.
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into impacts from (
    select c.currency,count(*) as student_charges,sum(v.charge) as current_charges,
      sum(v.amount_paid) as allocated_payments
    from public.student_lesson_charges c join public.student_lesson_coverage v using(student_id,lesson_id)
    where c.lesson_id in (select (r->>'lesson_id')::uuid from jsonb_array_elements(rows) r)
    group by c.currency
  ) x;
  select coalesce(jsonb_agg(distinct jsonb_build_object('lesson_id',l.id,'starts_at',l.starts_at,'title',l.title)),'[]') into warnings
  from jsonb_array_elements(rows) r join public.lessons l
    on l.status<>'cancelled' and l.id is distinct from nullif(r->>'lesson_id','')::uuid
    and l.starts_at < (r->>'starts_at')::timestamptz+make_interval(mins=>(r->>'duration_minutes')::int)
    and l.starts_at+make_interval(mins=>l.duration_minutes) > (r->>'starts_at')::timestamptz
  where r->>'action'<>'cancel'
    and l.id not in (select (other->>'lesson_id')::uuid from jsonb_array_elements(rows) other where other->>'lesson_id' is not null)
    and (l.class_id=coalesce((select class_id from public.subject_schedule_slots where id=p_slot),(p_change->>'class_id')::uuid)
    or exists(select 1 from public.lesson_teachers lt join public.teaching_assignments a on a.teacher_id=lt.teacher_id
      where lt.lesson_id=l.id and a.id=nullif(r->>'teaching_assignment_id','')::uuid));
  select coalesce(max(ch.revision),0) into revision from public.schedule_changes ch where slot_id=p_slot;
  return jsonb_build_object('rows',rows,'billing',impacts,'conflicts',warnings,
    'attendance_records',(select count(*) from public.attendance where lesson_id in
      (select (r->>'lesson_id')::uuid from jsonb_array_elements(rows) r)),
    'unassigned_lessons',(select count(*) from jsonb_array_elements(rows) r where r->>'action'<>'cancel' and r->>'teaching_assignment_id' is null),
    'token',md5(jsonb_build_object('rows',rows,'billing',impacts,'conflicts',warnings,'revision',revision,'change',p_change)::text));
end $$;

create function public.preview_schedule_change(p_slot uuid,p_change jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin return private.schedule_preview(p_slot,p_change); end $$;

create function public.save_schedule_change(p_slot uuid,p_change jsonb,p_request_id uuid,p_expected_token text) returns void
language plpgsql security definer set search_path='' as $$
declare preview jsonb; cohort uuid; existing public.schedule_changes;
begin
  if private.current_user_role() is distinct from 'admin' then raise exception 'Only administrators can change schedules'; end if;
  cohort:=coalesce((select class_id from public.subject_schedule_slots where id=p_slot),(p_change->>'class_id')::uuid);
  perform 1 from public.classes where id=cohort for update;
  if not found then raise exception 'Cohort not found'; end if;
  select * into existing from public.schedule_changes where id=p_request_id;
  if found then
    if existing.slot_id=p_slot and existing.settings=p_change then return; end if;
    raise exception 'This request was already used for a different change';
  end if;
  preview:=private.schedule_preview(p_slot,p_change);
  if p_expected_token is distinct from preview->>'token' then raise exception 'The schedule changed. Review a fresh preview before saving'; end if;
  if p_change->>'kind'='create' then
    insert into public.subject_schedule_slots(id,class_id,class_subject_id,teaching_assignment_id,day_of_week,
      starts_at,duration_minutes,timezone,effective_from,effective_until,repeat_weeks)
    values(p_slot,cohort,(p_change->>'class_subject_id')::uuid,nullif(p_change->>'teaching_assignment_id','')::uuid,
      (p_change->>'day_of_week')::int,(p_change->>'starts_at')::time,(p_change->>'duration_minutes')::int,p_change->>'timezone',
      (p_change->>'effective_from')::date,nullif(p_change->>'effective_until','')::date,(p_change->>'repeat_weeks')::int);
  end if;
  insert into public.schedule_changes(id,slot_id,effective_from,effective_until,settings,reason,created_by)
  values(p_request_id,p_slot,(p_change->>'effective_from')::date,nullif(p_change->>'effective_until','')::date,
    p_change,p_change->>'reason',auth.uid());
  insert into private.schedule_change_audit(request_id,preview,teacher_snapshots)
  select p_request_id,preview,coalesce(jsonb_agg(to_jsonb(lt)),'[]') from public.lesson_teachers lt
  where lt.lesson_id in (select (r->>'lesson_id')::uuid from jsonb_array_elements(preview->'rows') r);
  if p_change->>'kind'='exception' then
    update public.lessons set starts_at=(p_change->>'new_starts_at')::timestamptz,
      duration_minutes=(p_change->>'duration_minutes')::int,
      teaching_assignment_id=nullif(p_change->>'teaching_assignment_id','')::uuid,
      status=case when (p_change->>'paused')::boolean then 'cancelled'::public.lesson_status when status='completed' then status else coalesce(schedule_previous_status,'scheduled'::public.lesson_status) end,
      schedule_previous_status=case when (p_change->>'paused')::boolean and status<>'cancelled' then status
        when not (p_change->>'paused')::boolean then null else schedule_previous_status end,
      schedule_override=true,excluded_by_schedule=false where id=(p_change->>'lesson_id')::uuid;
  else perform private.apply_schedule_plan(p_slot,p_change);
  end if;
end $$;

-- Renew only active/draft cohorts. Completed dated cohorts need no daily work.
create function private.renew_cohort_schedules() returns void
language plpgsql security definer set search_path='' as $$
declare cohort uuid;
begin
  for cohort in select id from public.classes where status<>'archived' and ends_on is null order by id loop
    perform private.sync_cohort_schedule(cohort);
  end loop;
end $$;

revoke all on function private.schedule_settings(public.subject_schedule_slots),
  private.validate_schedule_change(uuid,jsonb),private.plan_schedule(uuid,jsonb),
  private.apply_schedule_plan(uuid,jsonb),private.schedule_preview(uuid,jsonb),
  private.reconcile_replaced_lesson_teacher(),private.reconcile_assignment_schedule(),private.renew_cohort_schedules()
from public,anon,authenticated;
revoke all on function public.preview_schedule_change(uuid,jsonb),public.save_schedule_change(uuid,jsonb,uuid,text) from public,anon;
grant execute on function public.preview_schedule_change(uuid,jsonb),public.save_schedule_change(uuid,jsonb,uuid,text) to authenticated;

-- Platform integration (the embedded PostgreSQL test runner excludes hosted Cron).
select cron.schedule('aura-cohort-schedules-daily','15 0 * * *','select private.renew_cohort_schedules()');

