-- Receipt cohort IDs remain provenance. Each receipt is consumed once per student/currency.
create or replace view public.student_lesson_coverage with (security_invoker = true) as
with charges as (
  select c.*, b.opening_paid_through,
    coalesce((select sum(p.amount) from public.payments p
      where p.student_id = c.student_id and lower(trim(p.currency)) = lower(trim(c.currency))), 0) as total_paid,
    case when c.cancelled or c.excused or (c.starts_at at time zone 'Asia/Dubai')::date <= b.opening_paid_through
      then 0 else c.lesson_price end as charge
  from public.student_lesson_charges c join public.cohort_student_billing b on b.student_id = c.student_id and b.class_id = c.class_id
), priced as (
  select *, coalesce(bool_or(charge is null) over (
    partition by student_id, class_id, lower(trim(currency)) order by starts_at, lesson_id
    rows between unbounded preceding and 1 preceding), false) as prior_unpriced
  from charges
), allocated as (
  -- A cohort waiting for prices cannot reserve money that other priced courses can use.
  select *, coalesce(sum(case when prior_unpriced then 0 else charge end) over (
    partition by student_id, lower(trim(currency)) order by starts_at, lesson_id
    rows between unbounded preceding and 1 preceding), 0) as prior_charges
  from priced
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


-- Recalculate derived cohort coverage dates for existing accounts after changing allocation.
do $$
declare student uuid;
begin
  for student in select distinct student_id from public.cohort_student_billing loop
    perform private.refresh_student_billing(student);
  end loop;
end $$;
