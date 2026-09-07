-- Keep announcement attribution available after an author account is removed and
-- avoid exposing staff profile records to students just to render a feed item.
alter table public.announcements
add column author_name text;

update public.announcements announcement
set author_name = coalesce(profile.full_name, 'Aura University')
from public.profiles profile
where profile.id = announcement.author_id;

update public.announcements
set author_name = 'Aura University'
where author_name is null or btrim(author_name) = '';

alter table public.announcements
alter column author_name set default 'Aura University',
alter column author_name set not null;

create or replace function private.stamp_announcement_author()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.author_id is not null then
    select profile.full_name
    into new.author_name
    from public.profiles profile
    where profile.id = new.author_id;
  end if;
  new.author_name := coalesce(nullif(btrim(new.author_name), ''), 'Aura University');
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function private.stamp_announcement_author()
from public, anon, authenticated;

create trigger stamp_announcement_author
before insert or update of author_id, title, body, audience, class_id
on public.announcements
for each row execute procedure private.stamp_announcement_author();

-- Ensure billing exists regardless of whether a student is created through the
-- dashboard, the management function, or a future trusted server integration.
create or replace function private.ensure_student_billing_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'student' then
    insert into public.billing_accounts (student_id)
    values (new.id)
    on conflict (student_id) do nothing;
  end if;
  return new;
end;
$$;

revoke execute on function private.ensure_student_billing_account()
from public, anon, authenticated;

create trigger ensure_student_billing_account
after insert or update of role on public.profiles
for each row execute procedure private.ensure_student_billing_account();

insert into public.billing_accounts (student_id)
select profile.id
from public.profiles profile
where profile.role = 'student'
on conflict (student_id) do nothing;

-- Teachers need names for colleagues assigned to the same cohort. Students only
-- see their own profile, while administrators retain the complete directory.
create or replace function private.can_view_profile(target_profile_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    target_profile_id = (select auth.uid())
    or private.current_user_role() = 'admin'
    or exists (
      select 1
      from public.profiles target
      where target.id = target_profile_id
        and target.role = 'student'
        and private.can_view_student(target.id)
    )
    or (
      private.current_user_role() = 'teacher'
      and exists (
        select 1
        from public.class_teachers own_membership
        join public.class_teachers peer_membership
          on peer_membership.class_id = own_membership.class_id
        where own_membership.teacher_id = (select auth.uid())
          and own_membership.status = 'active'
          and own_membership.left_at is null
          and peer_membership.teacher_id = target_profile_id
          and peer_membership.status = 'active'
          and peer_membership.left_at is null
      )
    )
  )
$$;

grant execute on function private.can_view_profile(uuid) to authenticated;

drop policy if exists "profiles_select_authorized" on public.profiles;
create policy "profiles_select_authorized"
on public.profiles for select to authenticated
using (private.can_view_profile(id));

-- Every table used by the browser Data API is explicitly granted because new
-- Supabase projects no longer expose public tables automatically.
grant select on public.profiles, public.classes, public.class_enrollments,
  public.class_teachers, public.subjects, public.class_subjects,
  public.teaching_assignments, public.subject_schedule_slots, public.lessons,
  public.attendance, public.lesson_homework, public.subject_performance,
  public.announcements, public.billing_accounts, public.payments,
  public.exam_results, public.certificates, public.lesson_teachers,
  public.teacher_payment_profiles, public.cohort_teacher_payment_rates
to authenticated;

grant select on public.lesson_attendance_register, public.lesson_homework_register
to authenticated;

grant insert, update on public.attendance, public.lesson_homework,
  public.subject_performance, public.announcements, public.billing_accounts,
  public.teacher_payment_profiles, public.cohort_teacher_payment_rates
to authenticated;
