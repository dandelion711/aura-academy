-- Preserve previously acknowledged coverage without inventing payment receipts.
alter table public.billing_accounts add column opening_paid_through date;
update public.billing_accounts set opening_paid_through = paid_through;

create table public.student_lesson_charges (
  student_id uuid not null references public.billing_accounts(student_id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  class_name text not null,
  title text not null,
  starts_at timestamptz not null,
  cancelled boolean not null default false,
  lesson_price numeric(10,2) check (lesson_price >= 0),
  currency text not null,
  primary key (student_id, lesson_id)
);
create index student_lesson_charges_lesson_idx on public.student_lesson_charges(lesson_id);
create index student_lesson_charges_class_idx on public.student_lesson_charges(class_id);
create index student_lesson_charges_order_idx on public.student_lesson_charges(student_id, starts_at, lesson_id);
alter table public.student_lesson_charges enable row level security;
revoke all on public.student_lesson_charges from public, anon, authenticated;
create policy charges_read_self_or_admin on public.student_lesson_charges for select to authenticated
using (student_id = (select auth.uid()) or private.current_user_role() = 'admin');
grant select on public.student_lesson_charges to authenticated;

-- Allocation is one chronological pool per student/currency; partial payments carry forward.
-- The copied lesson metadata lets former students read their own historical billing under RLS.
create view public.student_lesson_coverage with (security_invoker = true) as
with charges as (
  select c.*, b.opening_paid_through,
    coalesce((select sum(p.amount) from public.payments p
      where p.student_id = c.student_id and lower(trim(p.currency)) = lower(trim(c.currency))), 0) as total_paid,
    case when c.cancelled or (c.starts_at at time zone 'Asia/Dubai')::date <= b.opening_paid_through
      then 0 else c.lesson_price end as charge
  from public.student_lesson_charges c join public.billing_accounts b on b.student_id = c.student_id
), allocated as (
  select *, coalesce(sum(charge) over w, 0) as prior_charges,
    coalesce(bool_or(charge is null) over w, false) as prior_unpriced
  from charges
  window w as (partition by student_id, lower(trim(currency)) order by starts_at, lesson_id
    rows between unbounded preceding and 1 preceding)
)
select student_id, lesson_id, class_id, class_name, title, starts_at, currency, lesson_price,
  case when cancelled then 'cancelled'
    when (starts_at at time zone 'Asia/Dubai')::date <= opening_paid_through then 'opening_coverage'
    when charge is null then 'price_not_set'
    when prior_unpriced then 'unpaid'
    when total_paid >= prior_charges + charge then 'paid'
    when total_paid > prior_charges then 'partial' else 'unpaid' end as coverage_status,
  case when cancelled or charge is null or prior_unpriced then 0
    else least(charge, greatest(0, total_paid - prior_charges)) end as amount_paid,
  charge
from allocated;
revoke all on public.student_lesson_coverage from public, anon, authenticated;
grant select on public.student_lesson_coverage to authenticated;

-- Keep completed enrollment pauses so resuming never bills lessons missed during the pause.
create table private.student_billing_pauses (
  class_id uuid not null,
  student_id uuid not null,
  paused_at timestamptz not null,
  resumed_at timestamptz not null,
  primary key (student_id, class_id, paused_at),
  foreign key (class_id, student_id) references public.class_enrollments(class_id, student_id) on delete cascade,
  check (resumed_at >= paused_at)
);
alter table private.student_billing_pauses enable row level security;
revoke all on private.student_billing_pauses from public, anon, authenticated;
create function private.remember_student_billing_pause() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.left_at is not null and new.left_at is null and new.status = 'active' then
    insert into private.student_billing_pauses(class_id, student_id, paused_at, resumed_at)
    values (old.class_id, old.student_id, old.left_at, now()) on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function private.remember_student_billing_pause() from public, anon, authenticated;
create trigger remember_student_billing_pause before update on public.class_enrollments
for each row execute function private.remember_student_billing_pause();

-- Internal triggers must see all receipts even when invoked by a teacher changing a lesson.
-- No client has EXECUTE on these private functions or write access to the charge ledger.
create function private.refresh_student_billing(p_student uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.billing_accounts; coverage_date date;
begin
  select * into b from public.billing_accounts where student_id = p_student for update;
  if not found then return; end if;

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
    (student_id, lesson_id, class_id, class_name, title, starts_at, cancelled, lesson_price, currency)
  select p_student, l.id, l.class_id, cl.name, l.title, l.starts_at, l.status = 'cancelled',
    case when b.default_lesson_price > 0 then b.discounted_lesson_price end, b.currency
  from public.class_enrollments e join public.lessons l on l.class_id = e.class_id
  join public.classes cl on cl.id = l.class_id
  where e.student_id = p_student and l.starts_at >= e.enrolled_at
    and (e.left_at is null or l.starts_at < e.left_at)
    and (e.status = 'active' or e.left_at is not null)
      and not exists (select 1 from private.student_billing_pauses pause
        where pause.student_id = p_student and pause.class_id = e.class_id
          and l.starts_at >= pause.paused_at and l.starts_at < pause.resumed_at)
  on conflict (student_id, lesson_id) do update set
    class_id = excluded.class_id, class_name = excluded.class_name, title = excluded.title,
    starts_at = excluded.starts_at, cancelled = excluded.cancelled;

  -- Paid/part-paid and past lessons keep their agreed price. Unpriced lessons can be initialized.
  update public.student_lesson_charges c set
    lesson_price = case when b.default_lesson_price > 0 then b.discounted_lesson_price end,
    currency = b.currency
  from public.student_lesson_coverage v
  where c.student_id = p_student and v.student_id = c.student_id and v.lesson_id = c.lesson_id
    and (c.lesson_price is null or (c.starts_at > now() and (v.coverage_status = 'unpaid'
      or lower(trim(c.currency)) <> lower(trim(b.currency)))))
    and (c.lesson_price is distinct from (case when b.default_lesson_price > 0 then b.discounted_lesson_price end)
      or c.currency is distinct from b.currency);

  -- A date is covered only if ALL lessons on it and all earlier lessons are covered.
  select max((starts_at at time zone 'Asia/Dubai')::date) into coverage_date
  from public.student_lesson_coverage v where student_id = p_student and coverage_status = 'paid'
    and not exists (select 1 from public.student_lesson_coverage u where u.student_id = p_student
      and u.coverage_status in ('unpaid', 'partial', 'price_not_set')
      and (u.starts_at at time zone 'Asia/Dubai')::date <= (v.starts_at at time zone 'Asia/Dubai')::date);
  coverage_date := greatest(b.opening_paid_through, coverage_date);
  update public.billing_accounts set paid_through = coverage_date, updated_at = now()
    where student_id = p_student and paid_through is distinct from coverage_date;
end $$;
revoke all on function private.refresh_student_billing(uuid) from public, anon, authenticated;

create function private.billing_source_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare student uuid; old_class uuid; new_class uuid;
begin
  if tg_table_name = 'lessons' then
    if tg_op <> 'INSERT' then old_class := old.class_id; end if;
    if tg_op <> 'DELETE' then new_class := new.class_id; end if;
    for student in select distinct student_id from public.class_enrollments
      where class_id in (old_class, new_class) order by student_id
    loop perform private.refresh_student_billing(student); end loop;
  else
    for student in select distinct id from unnest(array[
      case when tg_op <> 'INSERT' then old.student_id end,
      case when tg_op <> 'DELETE' then new.student_id end]) as ids(id)
      where id is not null order by id
    loop perform private.refresh_student_billing(student); end loop;
  end if;
  return null;
end $$;
revoke all on function private.billing_source_changed() from public, anon, authenticated;
create trigger billing_lessons_changed after insert or update or delete on public.lessons
for each row execute function private.billing_source_changed();
create trigger billing_enrollment_changed after insert or update or delete on public.class_enrollments
for each row execute function private.billing_source_changed();
create trigger billing_payment_changed after insert or update or delete on public.payments
for each row execute function private.billing_source_changed();
create trigger billing_prices_changed after insert or update of default_lesson_price, discounted_lesson_price, currency
on public.billing_accounts for each row execute function private.billing_source_changed();

-- Clients cannot write derived coverage or the migration-only opening coverage.
revoke insert, update on public.billing_accounts from authenticated;
grant insert (student_id, price_per_lesson, default_lesson_price, discounted_lesson_price, currency, updated_at),
  update (price_per_lesson, default_lesson_price, discounted_lesson_price, currency, updated_at)
  on public.billing_accounts to authenticated;

create function private.validate_student_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare b public.billing_accounts;
begin
  select * into b from public.billing_accounts where student_id = new.student_id for update;
  if not found or b.default_lesson_price <= 0 then
    raise exception 'Set the student lesson price before adding a payment';
  end if;
  if new.amount <= 0 then raise exception 'Payment amount must be greater than zero'; end if;
  if new.paid_at > now() then raise exception 'Payment date cannot be in the future'; end if;
  if lower(trim(new.currency)) <> lower(trim(b.currency)) then
    raise exception 'Payment currency must match the student billing currency';
  end if;
  new.currency := b.currency;
  if length(trim(new.description)) = 0 then raise exception 'Payment description is required'; end if;
  return new;
end $$;
revoke all on function private.validate_student_payment() from public, anon, authenticated;
create trigger validate_student_payment before insert or update on public.payments
for each row execute function private.validate_student_payment();

create function private.validate_student_billing_currency() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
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
revoke all on function private.validate_student_billing_currency() from public, anon, authenticated;
create trigger validate_student_billing_currency before update on public.billing_accounts
for each row execute function private.validate_student_billing_currency();

do $$ declare student uuid; begin
  for student in select student_id from public.billing_accounts order by student_id
  loop perform private.refresh_student_billing(student); end loop;
end $$;
