-- Independent student terms and credit for each cohort; existing lesson snapshots are retained.
create table public.cohort_student_billing (
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  class_name text not null default 'Cohort',
  default_lesson_price numeric(10,2) not null default 0 check(default_lesson_price>=0),
  discounted_lesson_price numeric(10,2) not null default 0,
  discount_percent numeric(5,2) generated always as (case when default_lesson_price<=0 then 0
    else least(100,greatest(0,ceil((1-discounted_lesson_price/default_lesson_price)*100))) end) stored,
  currency text not null default 'USD' check(length(btrim(currency))>0),
  opening_paid_through date,
  paid_through date,
  inherits_legacy boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key(class_id,student_id),
  foreign key(class_id,student_id) references public.class_enrollments(class_id,student_id) on delete cascade,
  check(discounted_lesson_price between 0 and default_lesson_price)
);
create index cohort_student_billing_student_idx on public.cohort_student_billing(student_id);
alter table public.cohort_student_billing enable row level security;
revoke all on public.cohort_student_billing from public,anon,authenticated;
grant select on public.cohort_student_billing to authenticated;
create policy cohort_student_billing_read on public.cohort_student_billing for select to authenticated
using(student_id=(select auth.uid()) or private.current_user_role()='admin');
insert into public.cohort_student_billing(class_id,student_id,class_name,default_lesson_price,discounted_lesson_price,currency,opening_paid_through,paid_through)
select e.class_id,e.student_id,cl.name,b.default_lesson_price,b.discounted_lesson_price,b.currency,b.opening_paid_through,b.paid_through
from public.class_enrollments e join public.classes cl on cl.id=e.class_id join public.billing_accounts b on b.student_id=e.student_id;

alter table public.payments add column class_id uuid references public.classes(id) on delete restrict;
create index payments_student_cohort_currency_idx on public.payments(student_id,class_id,lower(trim(currency)));
create index payments_class_idx on public.payments(class_id);
-- Assign old receipts only when the student has exactly one cohort. Ambiguous receipts remain
-- unassigned, visible for review, and never count as credit in multiple cohorts.
alter table public.payments disable trigger validate_student_payment;
alter table public.payments disable trigger billing_payment_changed;
update public.payments p set class_id=x.class_id from (
  select student_id,min(class_id::text)::uuid as class_id from public.cohort_student_billing
  group by student_id having count(*)=1
) x where x.student_id=p.student_id;
alter table public.payments enable trigger validate_student_payment;
alter table public.payments enable trigger billing_payment_changed;

-- Snapshot existing paid agreements before credit is separated by cohort.
alter table public.student_lesson_charges add column price_locked boolean not null default false;
update public.student_lesson_charges c set price_locked=true where c.lesson_price is not null and
  (c.starts_at<=now() or exists(select 1 from public.student_lesson_coverage v
    where v.student_id=c.student_id and v.lesson_id=c.lesson_id and v.amount_paid>0));

create or replace view public.student_lesson_coverage with (security_invoker = true) as
with charges as (
  select c.*, b.opening_paid_through,
    coalesce((select sum(p.amount) from public.payments p
      where p.student_id = c.student_id and p.class_id = c.class_id and lower(trim(p.currency)) = lower(trim(c.currency))), 0) as total_paid,
    case when c.cancelled or c.excused or (c.starts_at at time zone 'Asia/Dubai')::date <= b.opening_paid_through
      then 0 else c.lesson_price end as charge
  from public.student_lesson_charges c join public.cohort_student_billing b on b.student_id = c.student_id and b.class_id = c.class_id
), allocated as (
  select *, coalesce(sum(charge) over w, 0) as prior_charges,
    coalesce(bool_or(charge is null) over w, false) as prior_unpriced
  from charges
  window w as (partition by student_id, class_id, lower(trim(currency)) order by starts_at, lesson_id
    rows between unbounded preceding and 1 preceding)
)
select student_id, lesson_id, class_id, class_name, title, starts_at, currency, lesson_price,
  case when cancelled then 'cancelled'
    when excused then 'excused'
    when (starts_at at time zone 'Asia/Dubai')::date <= opening_paid_through then 'opening_coverage'
    when charge is null then 'price_not_set'
    when prior_unpriced then 'unpaid'
    when total_paid >= prior_charges + charge then 'paid'
    when total_paid > prior_charges then 'partial' else 'unpaid' end as coverage_status,
  case when cancelled or excused or charge is null or prior_unpriced then 0
    else least(charge, greatest(0, total_paid - prior_charges)) end as amount_paid,
  charge
from allocated;
revoke all on public.student_lesson_coverage from public, anon, authenticated;
grant select on public.student_lesson_coverage to authenticated;

create or replace function private.refresh_student_billing(p_student uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.billing_accounts; coverage_date date;
begin
  select * into b from public.billing_accounts where student_id = p_student for update;
  if not found then return; end if;

  insert into public.cohort_student_billing(class_id,student_id,class_name,default_lesson_price,discounted_lesson_price,currency,opening_paid_through)
  select e.class_id,e.student_id,cl.name,b.default_lesson_price,b.discounted_lesson_price,b.currency,b.opening_paid_through
  from public.class_enrollments e join public.classes cl on cl.id=e.class_id where e.student_id=p_student on conflict(class_id,student_id) do nothing;
  -- Once paid/part-paid or started, a lesson retains its agreed price even if a later
  -- cancellation or payment correction changes where credit is currently allocated.
  update public.student_lesson_charges c set price_locked=true where c.student_id=p_student
    and not c.price_locked and c.lesson_price is not null and (c.starts_at<=now()
      or exists(select 1 from public.student_lesson_coverage v where v.student_id=c.student_id and v.lesson_id=c.lesson_id and v.amount_paid>0));
  -- Retain legacy defaults only until this cohort has explicit terms of its own.
  update public.cohort_student_billing set default_lesson_price=b.default_lesson_price,
    discounted_lesson_price=b.discounted_lesson_price,currency=b.currency
  where student_id=p_student and inherits_legacy and
    (default_lesson_price,discounted_lesson_price,currency) is distinct from
    (b.default_lesson_price,b.discounted_lesson_price,b.currency);

  delete from public.student_lesson_charges c where c.student_id = p_student and not exists (
    select 1 from public.class_enrollments e join public.lessons l on l.class_id = e.class_id
    where e.student_id = p_student and l.id = c.lesson_id and l.starts_at >= e.enrolled_at
      and (e.left_at is null or l.starts_at < e.left_at)
      and (e.status = 'active' or e.left_at is not null)
      and not exists (select 1 from private.student_billing_pauses pause
        where pause.student_id = p_student and pause.class_id = e.class_id
          and l.starts_at >= pause.paused_at and l.starts_at < pause.resumed_at)
  );

  insert into public.student_lesson_charges
    (student_id, lesson_id, class_id, class_name, title, starts_at, cancelled, excused, lesson_price, currency)
  select p_student, l.id, l.class_id, cl.name, l.title, l.starts_at, l.status = 'cancelled',
    exists(select 1 from public.attendance a where a.lesson_id = l.id and a.student_id = p_student and a.status = 'excused'),
    case when cb.default_lesson_price > 0 then cb.discounted_lesson_price end, cb.currency
  from public.class_enrollments e join public.lessons l on l.class_id = e.class_id
  join public.classes cl on cl.id = l.class_id
  join public.cohort_student_billing cb on cb.class_id=l.class_id and cb.student_id=p_student
  where e.student_id = p_student and l.starts_at >= e.enrolled_at
    and (e.left_at is null or l.starts_at < e.left_at)
    and (e.status = 'active' or e.left_at is not null)
      and not exists (select 1 from private.student_billing_pauses pause
        where pause.student_id = p_student and pause.class_id = e.class_id
          and l.starts_at >= pause.paused_at and l.starts_at < pause.resumed_at)
  on conflict (student_id, lesson_id) do update set
    class_id = excluded.class_id, class_name = excluded.class_name, title = excluded.title,
    starts_at = excluded.starts_at, cancelled = excluded.cancelled, excused = excluded.excused;

  -- Paid/part-paid and past lessons keep their agreed price. Unpriced lessons can be initialized.
  update public.student_lesson_charges c set
    lesson_price = case when cb.default_lesson_price > 0 then cb.discounted_lesson_price end,
    currency = cb.currency
  from public.student_lesson_coverage v join public.cohort_student_billing cb on cb.student_id=v.student_id and cb.class_id=v.class_id
  where c.student_id = p_student and not c.price_locked and v.student_id = c.student_id and v.lesson_id = c.lesson_id
    and (c.lesson_price is null or (c.starts_at > now() and (v.coverage_status = 'unpaid'
      or lower(trim(c.currency)) <> lower(trim(cb.currency)))))
    and (c.lesson_price is distinct from (case when cb.default_lesson_price > 0 then cb.discounted_lesson_price end)
      or c.currency is distinct from cb.currency);

  -- Coverage and credit are independent for each student/cohort/currency.
  update public.cohort_student_billing cb set paid_through=greatest(cb.opening_paid_through,(
    select max((v.starts_at at time zone 'Asia/Dubai')::date)
    from public.student_lesson_coverage v where v.student_id=p_student and v.class_id=cb.class_id and v.coverage_status='paid'
      and not exists(select 1 from public.student_lesson_coverage u where u.student_id=p_student and u.class_id=cb.class_id
        and u.coverage_status in ('unpaid','partial','price_not_set')
        and (u.starts_at at time zone 'Asia/Dubai')::date<=(v.starts_at at time zone 'Asia/Dubai')::date)
  )),updated_at=now() where cb.student_id=p_student;
  -- Compatibility summary: never present one cohort's coverage as coverage for all cohorts.
  select case when count(*)=count(cb.paid_through) then min(cb.paid_through) end into coverage_date
  from public.cohort_student_billing cb join public.class_enrollments e using(class_id,student_id)
  where cb.student_id=p_student and ((e.status='active' and e.left_at is null) or not exists(select 1 from public.class_enrollments active_e where active_e.student_id=p_student and active_e.status='active' and active_e.left_at is null));
  update public.billing_accounts set paid_through=coverage_date,updated_at=now()
  where student_id=p_student and paid_through is distinct from coverage_date;
end $$;
revoke all on function private.refresh_student_billing(uuid) from public, anon, authenticated;



create or replace function private.validate_student_payment() returns trigger
language plpgsql security definer set search_path='' as $$
declare b public.cohort_student_billing; inferred uuid;
begin
  -- Preserve compatibility for a single-cohort client; ambiguity is never guessed.
  if new.class_id is null then
    select min(class_id::text)::uuid into inferred from public.cohort_student_billing
    where student_id=new.student_id having count(*)=1;
    new.class_id:=inferred;
  end if;
  if new.class_id is null then raise exception 'Choose a cohort for this payment'; end if;
  perform 1 from public.billing_accounts where student_id=new.student_id for update;
  select * into b from public.cohort_student_billing where student_id=new.student_id and class_id=new.class_id;
  if not found or b.default_lesson_price<=0 then raise exception 'Set the student lesson price for this cohort before adding a payment'; end if;
  if new.amount<=0 then raise exception 'Payment amount must be greater than zero'; end if;
  if new.paid_at>now() then raise exception 'Payment date cannot be in the future'; end if;
  if lower(trim(new.currency))<>lower(trim(b.currency)) then raise exception 'Payment currency must match this cohort billing currency'; end if;
  if length(trim(new.description))=0 then raise exception 'Payment description is required'; end if;
  new.currency:=b.currency;
  return new;
end $$;

create function public.save_cohort_student_billing(p_class uuid,p_student uuid,p_default numeric,p_discounted numeric,p_currency text)
returns void language plpgsql security definer set search_path='' as $$
declare b public.cohort_student_billing;
begin
  if private.current_user_role() is distinct from 'admin' then raise exception 'Only administrators can change cohort billing'; end if;
  if p_default is null or p_default<=0 or p_discounted is null or p_discounted<0 or p_discounted>p_default
    or p_currency is null or length(btrim(p_currency))=0 then raise exception 'Enter valid cohort lesson prices and currency'; end if;
  perform 1 from public.billing_accounts where student_id=p_student for update;
  select * into b from public.cohort_student_billing where student_id=p_student and class_id=p_class for update;
  if not found then raise exception 'Student is not enrolled in this cohort'; end if;
  if lower(trim(b.currency))<>lower(trim(p_currency)) then
    if exists(select 1 from public.payments where student_id=p_student and class_id=p_class) then
      raise exception 'Cannot change cohort currency after payments have been recorded'; end if;
    if exists(select 1 from public.student_lesson_charges where student_id=p_student and class_id=p_class and starts_at<=now() and lesson_price is not null) then
      raise exception 'Cannot change cohort currency after priced lessons have started'; end if;
    if exists(select 1 from public.student_lesson_charges where student_id=p_student and class_id=p_class and price_locked) then
      raise exception 'Cannot change cohort currency after lesson prices have been agreed'; end if;
  end if;
  update public.cohort_student_billing set default_lesson_price=p_default,discounted_lesson_price=p_discounted,
    currency=btrim(p_currency),inherits_legacy=false,updated_at=now() where student_id=p_student and class_id=p_class;
  perform private.refresh_student_billing(p_student);
end $$;
revoke all on function public.save_cohort_student_billing(uuid,uuid,numeric,numeric,text) from public,anon;
grant execute on function public.save_cohort_student_billing(uuid,uuid,numeric,numeric,text) to authenticated;

-- Save all cohort teacher rates and their payment profile atomically.
create function public.save_teacher_cohort_payment_terms(p_teacher uuid,p_rates jsonb,p_next_pay_date date,p_status text)
returns void language plpgsql security definer set search_path='' as $$
declare r record;
begin
  if private.current_user_role() is distinct from 'admin' then raise exception 'Only administrators can change teacher payment terms'; end if;
  if p_rates is null or jsonb_typeof(p_rates)<>'object' or p_status not in ('active','on_hold') or p_status is null then
    raise exception 'Enter valid teacher payment terms'; end if;
  for r in select * from jsonb_each(p_rates) order by key loop
    if (r.value->>'amount')::numeric is null or (r.value->>'amount')::numeric<0
      or length(btrim(coalesce(r.value->>'currency','')))=0 then raise exception 'Enter valid cohort teacher rates'; end if;
    insert into public.cohort_teacher_payment_rates(class_id,teacher_id,hourly_rate,currency)
      values(r.key::uuid,p_teacher,(r.value->>'amount')::numeric,btrim(r.value->>'currency'))
      on conflict(class_id,teacher_id) do update set hourly_rate=excluded.hourly_rate,currency=excluded.currency;
  end loop;
  insert into public.teacher_payment_profiles(teacher_id,next_pay_date,status)
    values(p_teacher,p_next_pay_date,p_status)
    on conflict(teacher_id) do update set next_pay_date=excluded.next_pay_date,status=excluded.status,updated_at=now();
end $$;
revoke all on function public.save_teacher_cohort_payment_terms(uuid,jsonb,date,text) from public,anon;
grant execute on function public.save_teacher_cohort_payment_terms(uuid,jsonb,date,text) to authenticated;

do $$ declare student uuid; begin
  for student in select student_id from public.billing_accounts order by student_id loop
    perform private.refresh_student_billing(student);
  end loop;
end $$;

-- Block legacy editors from replacing multiple cohort rates with one global price.
create or replace function private.validate_student_billing_currency() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.default_lesson_price,new.discounted_lesson_price,new.currency) is distinct from
    (old.default_lesson_price,old.discounted_lesson_price,old.currency) and (
      (select count(*) from public.cohort_student_billing where student_id=old.student_id)>1
      or exists(select 1 from public.cohort_student_billing where student_id=old.student_id and not inherits_legacy)
    ) then raise exception 'Set lesson prices on the student cohort billing account'; end if;
  if lower(trim(new.currency)) <> lower(trim(old.currency)) and exists (
    select 1 from public.payments where student_id = old.student_id
  ) then raise exception 'Cannot change billing currency after payments have been recorded'; end if;
  if lower(trim(new.currency)) <> lower(trim(old.currency)) and exists (
    select 1 from public.student_lesson_charges where student_id = old.student_id
      and starts_at <= now() and lesson_price is not null
  ) then raise exception 'Cannot change billing currency after priced lessons have started'; end if;
  if new.default_lesson_price <= 0 and old.default_lesson_price > 0 then
    raise exception 'Default lesson price must be greater than zero';
  end if;
  return new;
end $$;

-- Reminders name the cohort and open the matching account, even when two cohorts share a date.
create index cohort_student_billing_coverage_idx on public.cohort_student_billing(paid_through) where paid_through is not null;
create or replace function private.generate_payment_reminders(p_now timestamptz default now(), p_student uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  -- Lock accounts so coverage edits and the scheduler cannot leave a stale active reminder.
  perform 1 from public.billing_accounts b where (p_student is null or b.student_id = p_student) order by b.student_id for update;
  update public.notifications n set resolved_at = now() where n.kind = 'payment' and n.resolved_at is null
    and (p_student is null or n.recipient_id = p_student) and not exists (
      select 1 from public.cohort_student_billing b join public.class_enrollments e using(class_id,student_id) where b.student_id = n.recipient_id and b.class_id::text=n.target->>'cohort' and b.paid_through::text = n.target->>'paid_through' and e.status='active' and e.left_at is null);
  insert into public.notifications(recipient_id, kind, event_key, title, body, target)
  select b.student_id, 'payment', 'payment:' || b.class_id || ':' || b.paid_through, 'Payment coverage ends soon',
    b.class_name || ': your payment coverage ends on ' || to_char(b.paid_through, 'DD Mon YYYY') || '.',
    jsonb_build_object('view','billing','cohort',b.class_id,'paid_through',b.paid_through)
  from public.cohort_student_billing b join public.class_enrollments e using(class_id,student_id) join public.profiles p on p.id = b.student_id
  where e.status='active' and e.left_at is null and p.role = 'student' and p.status = 'active' and b.paid_through is not null
    and (p_student is null or b.student_id = p_student)
    and p_now >= (((b.paid_through - 7) + time '09:00') at time zone 'Asia/Dubai')
    and (p_now at time zone 'Asia/Dubai')::date <= b.paid_through
  on conflict(recipient_id, event_key) do update set resolved_at = null
    where notifications.resolved_at is not null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

drop trigger payment_coverage_changed on public.billing_accounts;
create trigger cohort_payment_coverage_inserted after insert on public.cohort_student_billing
for each row execute function private.payment_coverage_changed();
create trigger cohort_payment_coverage_changed after update of paid_through on public.cohort_student_billing
for each row when(old.paid_through is distinct from new.paid_through) execute function private.payment_coverage_changed();
-- Resolve superseded global notices without deleting the notification history.
update public.notifications set resolved_at=now() where kind='payment' and resolved_at is null and not (target ? 'cohort');

create or replace function private.notification_health() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_last timestamptz; v_failed bigint := 0;
begin
  if auth.uid() is null or private.current_user_role() <> 'admin'
    or not exists(select 1 from public.profiles where id = auth.uid() and status = 'active') then raise exception 'Administrator access required'; end if;
  select max(ran_at) into v_last from private.notification_job_runs;
  if to_regclass('cron.job_run_details') is not null then
    execute 'select count(*) from cron.job_run_details d join cron.job j using(jobid) where j.jobname = ''aura-notifications-hourly'' and d.status = ''failed'' and d.start_time > now() - interval ''24 hours''' into v_failed;
  end if;
  return jsonb_build_object('last_run', v_last, 'failed_runs', v_failed,
    'missing_billing_dates', (select count(*) from public.cohort_student_billing b join public.class_enrollments e using(class_id,student_id) join public.profiles p on p.id=b.student_id where b.paid_through is null and e.status='active' and e.left_at is null and p.status='active' and p.role='student'));
end;
$$;
