-- Keep normal teaching bounded when one subject needs a replacement lesson.
alter table public.classes add column regular_ends_on date;
update public.classes set regular_ends_on=ends_on;
alter table public.lessons add column makeup_for_lesson_id uuid references public.lessons(id) on delete restrict,
  add column cancellation_reason text;
create unique index lessons_makeup_source_idx on public.lessons(makeup_for_lesson_id) where makeup_for_lesson_id is not null and status<>'cancelled';
create table private.lesson_cancellation_audit (
  request_id uuid primary key,
  lesson_id uuid not null references public.lessons(id) on delete restrict,
  created_by uuid references public.profiles(id) on delete set null,
  reason text not null,
  result jsonb not null,
  created_at timestamptz not null default now()
);
create index lesson_cancellation_audit_lesson_idx on private.lesson_cancellation_audit(lesson_id);
create index lesson_cancellation_audit_author_idx on private.lesson_cancellation_audit(created_by);
alter table private.lesson_cancellation_audit enable row level security;
revoke all on private.lesson_cancellation_audit from public,anon,authenticated;

-- Invoker context distinguishes direct client edits from the narrowly authorized RPC below.
create or replace function private.check_cohort_dates_permission() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if current_user in ('authenticated','anon') then
    if private.current_user_role() is distinct from 'admin' then
      raise exception 'Only administrators can change cohort dates';
    end if;
    if new.ends_on is distinct from old.ends_on then new.regular_ends_on:=new.ends_on; end if;
  end if;
  return new;
end $$;
create function private.initialize_regular_end() returns trigger
language plpgsql set search_path='' as $$
begin new.regular_ends_on:=new.ends_on; return new; end $$;
create trigger initialize_regular_end before insert on public.classes for each row execute function private.initialize_regular_end();
revoke all on function private.initialize_regular_end() from public,anon,authenticated;

create or replace function public.set_cohort_dates(p_cohort uuid,p_starts_on date,p_ends_on date) returns void
language plpgsql security invoker set search_path='' as $$
begin
  if private.current_user_role() is distinct from 'admin' then raise exception 'Only administrators can change cohort dates'; end if;
  if p_starts_on is null or p_ends_on is null or p_ends_on<p_starts_on then
    raise exception 'Choose a beginning date and an ending date on or after it'; end if;
  if exists(select 1 from public.lessons l join public.subject_schedule_slots s on s.id=l.subject_schedule_slot_id
    where l.class_id=p_cohort and l.makeup_for_lesson_id is not null and l.status<>'cancelled'
    and (l.starts_at at time zone s.timezone)::date>p_ends_on) then
    raise exception 'Move or cancel replacement lessons beyond the proposed ending date first'; end if;
  update public.classes set starts_on=p_starts_on,ends_on=p_ends_on,regular_ends_on=case when ends_on is distinct from p_ends_on then p_ends_on else regular_ends_on end,updated_at=now() where id=p_cohort;
  if not found then raise exception 'Cohort not found'; end if;
end $$;

create or replace function private.plan_schedule(p_slot uuid,p_change jsonb default null)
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
  select s.*,c.starts_on as cohort_starts_on,c.regular_ends_on as cohort_ends_on,greatest(c.starts_on,least(s.effective_from,
      (select min(ch.effective_from) from public.schedule_changes ch where ch.slot_id=s.id),
      case when p_change->>'kind'='change' then (p_change->>'effective_from')::date end)) as first_day,
    coalesce(c.regular_ends_on,greatest(s.effective_from,c.starts_on,(now() at time zone s.timezone)::date)+90) as last_day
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

-- Search the subject's complete dated plan, not just the cancelled lesson's weekday.
-- Bound the search to three years; an ended plan must not cause an infinite loop.
create function private.next_makeup(p_subject uuid,p_after date)
returns table(slot_id uuid,occurrence_on date,starts_at timestamptz,duration_minutes integer,
  teaching_assignment_id uuid,timezone text,ends_on date)
language sql stable set search_path='' as $$
with dates as (
  select s.*,g.day::date as occurrence from public.subject_schedule_slots s
  join public.class_subjects cs on cs.id=s.class_subject_id and cs.status='active'
  cross join lateral generate_series(greatest(s.effective_from,p_after-6)::timestamp,
    (p_after+1096)::timestamp,interval '1 day') g(day)
  where s.class_subject_id=p_subject and extract(dow from g.day)=s.day_of_week
), configured as (
  select d.*,coalesce(ch.settings,private.schedule_settings((select s from public.subject_schedule_slots s where s.id=d.id))||jsonb_build_object('paused',
    coalesce(d.occurrence>=d.effective_until,false))) as cfg
  from dates d
  left join lateral (select c.settings from public.schedule_changes c where c.slot_id=d.id
    and c.settings->>'kind'<>'exception' and c.effective_from<=d.occurrence
    and (c.effective_until is null or d.occurrence<c.effective_until)
    order by c.revision desc limit 1) ch on true
), candidates as (
  select d.id,d.class_id,d.occurrence,d.cfg,
    d.occurrence+((coalesce((d.cfg->>'day_of_week')::int,d.day_of_week)+6)%7-(d.day_of_week+6)%7) as actual_day
  from configured d where not coalesce((d.cfg->>'paused')::boolean,false)
    and ((d.occurrence-d.effective_from)/7)%coalesce((d.cfg->>'repeat_weeks')::int,1)=0
), timed as (
  select c.*, (c.actual_day+(c.cfg->>'starts_at')::time) at time zone (c.cfg->>'timezone') as actual_start,
    (c.cfg->>'duration_minutes')::int as minutes,a.id as assignment_id,a.teacher_id
  from candidates c join public.teaching_assignments a on a.id=nullif(c.cfg->>'teaching_assignment_id','')::uuid
    and a.status='active' and a.teacher_id is not null and c.actual_day>=a.starts_on and (a.ends_on is null or c.actual_day<=a.ends_on)
  where c.actual_day>p_after
)
select t.id,t.occurrence,t.actual_start,t.minutes,t.assignment_id,t.cfg->>'timezone',t.actual_day
from timed t where t.actual_start>now()
  -- Reject nonexistent/ambiguous local times at DST transitions.
  and (t.actual_start at time zone (t.cfg->>'timezone'))::time=(t.cfg->>'starts_at')::time
  and not exists(select 1 from generate_series(-120,120,30) delta where delta<>0
    and ((t.actual_start+make_interval(mins=>delta)) at time zone (t.cfg->>'timezone'))
      =(t.actual_start at time zone (t.cfg->>'timezone')))
  and not exists(select 1 from public.lessons l where l.subject_schedule_slot_id=t.id and l.occurrence_on=t.occurrence)
  and not exists(select 1 from public.lessons l where l.status<>'cancelled'
    and l.starts_at<t.actual_start+make_interval(mins=>t.minutes)
    and l.starts_at+make_interval(mins=>l.duration_minutes)>t.actual_start
    and (l.class_id=t.class_id or exists(select 1 from public.lesson_teachers lt
      where lt.lesson_id=l.id and lt.teacher_id=t.teacher_id)))
order by t.actual_start,t.id limit 1
$$;

create function private.check_lesson_cancellation(p_lesson uuid) returns public.lessons
language plpgsql set search_path='' as $$
declare l public.lessons;
begin
  select * into l from public.lessons where id=p_lesson;
  if auth.uid() is null or not found or not (
    private.current_user_role()='admin' or (private.current_user_role()='teacher'
      and private.is_teacher_of_subject(l.class_subject_id)
      and exists(select 1 from public.lesson_teachers lt where lt.lesson_id=l.id and lt.teacher_id=auth.uid()))
  ) then raise exception 'Only an administrator or the assigned teacher can cancel this lesson'; end if;
  return l;
end $$;

create function public.preview_lesson_cancellation(p_lesson uuid,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare l public.lessons; c public.classes; replacement record; result jsonb;
begin
  l:=private.check_lesson_cancellation(p_lesson);
  if length(btrim(coalesce(p_reason,'')))=0 then raise exception 'Enter a cancellation reason'; end if;
  if l.status<>'scheduled' or l.starts_at<=now() then raise exception 'Only upcoming scheduled lessons can be cancelled and replaced'; end if;
  select * into c from public.classes where id=l.class_id;
  if c.status='archived' then raise exception 'Archived cohorts cannot be extended'; end if;
  if c.ends_on is null then raise exception 'An administrator must set a cohort end date before adding replacement lessons'; end if;
  if l.subject_schedule_slot_id is null then raise exception 'An administrator must add a dated teaching plan before replacing this lesson'; end if;
  select * into replacement from private.next_makeup(l.class_subject_id,c.ends_on);
  if not found then raise exception 'No eligible replacement within three years. Ask an administrator to extend the teaching plan or teacher assignment'; end if;
  result:=jsonb_build_object('lesson_id',l.id,'old_starts_at',l.starts_at,'old_ends_on',c.ends_on,
    'new_ends_on',replacement.ends_on,'replacement',to_jsonb(replacement),'reason',btrim(p_reason));
  return result||jsonb_build_object('token',md5(result::text));
end $$;

create function public.cancel_lesson_with_makeup(p_lesson uuid,p_reason text,p_request_id uuid,p_expected_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare l public.lessons; preview jsonb; existing private.lesson_cancellation_audit; replacement uuid;
begin
  l:=private.check_lesson_cancellation(p_lesson);
  perform pg_catalog.pg_advisory_xact_lock(684291731);
  -- Every schedule mutation for this cohort follows this same lock ordering.
  perform 1 from public.classes where id=l.class_id for update;
  perform 1 from public.lessons where id=p_lesson for update;
  select * into existing from private.lesson_cancellation_audit where request_id=p_request_id;
  if found then
    if existing.lesson_id=p_lesson and existing.reason=btrim(p_reason) and existing.created_by=auth.uid() then return existing.result; end if;
    raise exception 'This request was already used for a different cancellation';
  end if;
  preview:=public.preview_lesson_cancellation(p_lesson,p_reason);
  if p_expected_token is distinct from preview->>'token' then raise exception 'The schedule changed. Review a fresh preview before saving'; end if;
  if exists(select 1 from public.lessons where makeup_for_lesson_id=p_lesson and status<>'cancelled') then
    raise exception 'This lesson already has a replacement record. Ask an administrator to review its history'; end if;
  update public.lessons set status='cancelled',schedule_previous_status=status,
    schedule_override=true,excluded_by_schedule=false,cancellation_reason=btrim(p_reason) where id=p_lesson;
  insert into public.lessons(class_id,class_subject_id,subject_schedule_slot_id,occurrence_on,
    teaching_assignment_id,title,starts_at,duration_minutes,status,schedule_override,makeup_for_lesson_id)
  values(l.class_id,l.class_subject_id,(preview#>>'{replacement,slot_id}')::uuid,
    (preview#>>'{replacement,occurrence_on}')::date,(preview#>>'{replacement,teaching_assignment_id}')::uuid,
    l.title,(preview#>>'{replacement,starts_at}')::timestamptz,(preview#>>'{replacement,duration_minutes}')::int,
    'scheduled',true,l.id) returning id into replacement;
  -- Standard billing triggers allocate released credit; original charges and receipts stay intact.
  update public.classes set ends_on=(preview->>'new_ends_on')::date,updated_at=now() where id=l.class_id;
  preview:=preview||jsonb_build_object('replacement_id',replacement);
  insert into private.lesson_cancellation_audit(request_id,lesson_id,created_by,reason,result)
    values(p_request_id,p_lesson,auth.uid(),btrim(p_reason),preview);
  return preview;
end $$;

revoke all on function private.next_makeup(uuid,date),private.check_lesson_cancellation(uuid) from public,anon,authenticated;
revoke all on function public.preview_lesson_cancellation(uuid,text),public.cancel_lesson_with_makeup(uuid,text,uuid,text) from public,anon;
grant execute on function public.preview_lesson_cancellation(uuid,text),public.cancel_lesson_with_makeup(uuid,text,uuid,text) to authenticated;

-- The existing administrator editor uses the same replacement rule for future cancellations.
create or replace function public.preview_schedule_change(p_slot uuid,p_change jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare preview jsonb; makeup jsonb; retired jsonb; impacts jsonb;
begin
  preview:=private.schedule_preview(p_slot,p_change);
  if p_change->>'kind'='exception' and coalesce((p_change->>'paused')::boolean,false)
    and not coalesce((p_change->>'historical')::boolean,false) then
    makeup:=public.preview_lesson_cancellation((p_change->>'lesson_id')::uuid,p_change->>'reason');
    return preview||jsonb_build_object('makeup',makeup,'token',makeup->>'token');
  end if;
  if p_change->>'kind'='exception' and not coalesce((p_change->>'paused')::boolean,false) then
    with recursive descendants as (
      select l.* from public.lessons l where makeup_for_lesson_id=(p_change->>'lesson_id')::uuid
      union all select l.* from public.lessons l join descendants d on l.makeup_for_lesson_id=d.id
    ) select coalesce(jsonb_agg(jsonb_build_object('occurrence_on',d.occurrence_on,'lesson_id',d.id,
      'action','cancel','old_starts_at',d.starts_at,'old_duration_minutes',d.duration_minutes,
      'old_teaching_assignment_id',d.teaching_assignment_id)),'[]') into retired from descendants d where d.status<>'cancelled';
    if jsonb_array_length(retired)>0 then
      preview:=preview||jsonb_build_object('rows',(preview->'rows')||retired);
      select coalesce(jsonb_agg(to_jsonb(x)),'[]') into impacts from (
        select c.currency,count(*) as student_charges,sum(v.charge) as current_charges,sum(v.amount_paid) as allocated_payments
        from public.student_lesson_charges c join public.student_lesson_coverage v using(student_id,lesson_id)
        where c.lesson_id in(select (r->>'lesson_id')::uuid from jsonb_array_elements(preview->'rows') r) group by c.currency
      ) x;
      preview:=preview||jsonb_build_object('billing',impacts,'attendance_records',
        (select count(*) from public.attendance where lesson_id in(select (r->>'lesson_id')::uuid from jsonb_array_elements(preview->'rows') r)));
      preview:=preview||jsonb_build_object('token',md5(preview::text));
    end if;
  end if;
  return preview;
end $$;
create or replace function public.save_schedule_change(p_slot uuid,p_change jsonb,p_request_id uuid,p_expected_token text) returns void
language plpgsql security definer set search_path='' as $$
declare preview jsonb; cohort uuid; existing public.schedule_changes;
begin
  if private.current_user_role() is distinct from 'admin' then raise exception 'Only administrators can change schedules'; end if;
  if p_change->>'kind'='exception' and coalesce((p_change->>'paused')::boolean,false)
    and not coalesce((p_change->>'historical')::boolean,false) then
    perform public.cancel_lesson_with_makeup((p_change->>'lesson_id')::uuid,p_change->>'reason',p_request_id,p_expected_token);
    return;
  end if;
  cohort:=coalesce((select class_id from public.subject_schedule_slots where id=p_slot),(p_change->>'class_id')::uuid);
  perform 1 from public.classes where id=cohort for update;
  if not found then raise exception 'Cohort not found'; end if;
  select * into existing from public.schedule_changes where id=p_request_id;
  if found then
    if existing.slot_id=p_slot and existing.settings=p_change then return; end if;
    raise exception 'This request was already used for a different change';
  end if;
  preview:=public.preview_schedule_change(p_slot,p_change);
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
  if p_change->>'kind'='exception' and not coalesce((p_change->>'paused')::boolean,false) then
    if exists(with recursive descendants as (
      select l.* from public.lessons l where makeup_for_lesson_id=(p_change->>'lesson_id')::uuid
      union all select l.* from public.lessons l join descendants d on l.makeup_for_lesson_id=d.id
    ) select 1 from descendants d where d.status<>'cancelled' and
      (d.starts_at<=now() or d.status='completed' or exists(select 1 from public.attendance a where a.lesson_id=d.id))) then
      raise exception 'A replacement has already been used. Review it before restoring the original lesson';
    end if;
    with recursive descendants as (
      select id from public.lessons where makeup_for_lesson_id=(p_change->>'lesson_id')::uuid
      union all select l.id from public.lessons l join descendants d on l.makeup_for_lesson_id=d.id
    ) update public.lessons set status='cancelled',schedule_override=true,excluded_by_schedule=false,
      cancellation_reason='Original lesson restored' where id in(select id from descendants) and status<>'cancelled';
  end if;
  if p_change->>'kind'='exception' then
    update public.lessons set starts_at=(p_change->>'new_starts_at')::timestamptz,
      duration_minutes=(p_change->>'duration_minutes')::int,
      teaching_assignment_id=nullif(p_change->>'teaching_assignment_id','')::uuid,
      status=case when (p_change->>'paused')::boolean then 'cancelled'::public.lesson_status when status='completed' then status else coalesce(schedule_previous_status,'scheduled'::public.lesson_status) end,
      schedule_previous_status=case when (p_change->>'paused')::boolean and status<>'cancelled' then status
        when not (p_change->>'paused')::boolean then null else schedule_previous_status end,
      schedule_override=true,excluded_by_schedule=false,cancellation_reason=case when (p_change->>'paused')::boolean then p_change->>'reason' else null end where id=(p_change->>'lesson_id')::uuid;
  else perform private.apply_schedule_plan(p_slot,p_change);
  end if;
end $$;

-- Client-written metadata must not forge replacement relationships or bypass reviewed restoration.
create function private.guard_makeup_metadata() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if current_user in ('authenticated','anon') then
    if tg_op='INSERT' then
      if new.makeup_for_lesson_id is not null or new.cancellation_reason is not null then
        raise exception 'Use the reviewed cancellation action'; end if;
    else
      if new.makeup_for_lesson_id is distinct from old.makeup_for_lesson_id
        or new.cancellation_reason is distinct from old.cancellation_reason
        or (new.status is distinct from old.status and (old.makeup_for_lesson_id is not null
          or exists(select 1 from public.lessons where makeup_for_lesson_id=old.id and status<>'cancelled'))) then
        raise exception 'Use the reviewed schedule action for replacement lessons'; end if;
    end if;
  end if;
  return new;
end $$;
create trigger guard_makeup_metadata before insert or update on public.lessons
for each row execute function private.guard_makeup_metadata();
revoke all on function private.guard_makeup_metadata() from public,anon,authenticated;
