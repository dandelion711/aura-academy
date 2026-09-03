create extension if not exists pgcrypto;

create type public.user_role as enum ('student', 'teacher', 'admin');
create type public.user_status as enum ('active', 'paused', 'invited');
create type public.attendance_status as enum ('present', 'late', 'absent', 'excused');
create type public.submission_status as enum ('todo', 'submitted', 'graded');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.user_role not null default 'student',
  full_name text not null,
  email text not null,
  avatar_url text,
  specialty text,
  phone text,
  timezone text not null default 'Asia/Dubai',
  status public.user_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  language text not null default 'English',
  level text not null,
  teacher_id uuid references public.profiles(id) on delete set null,
  schedule_label text,
  meeting_url text,
  color text not null default '#74a9d8',
  starts_on date,
  ends_on date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.class_enrollments (
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  status public.user_status not null default 'active',
  primary key (class_id, student_id)
);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  title text not null,
  focus text,
  starts_at timestamptz not null,
  duration_minutes integer not null default 60 check (duration_minutes > 0),
  meeting_url text,
  notes text,
  created_at timestamptz not null default now()
);

create table public.attendance (
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  status public.attendance_status not null,
  note text,
  marked_by uuid references public.profiles(id) on delete set null,
  marked_at timestamptz not null default now(),
  primary key (lesson_id, student_id)
);

create table public.billing_accounts (
  student_id uuid primary key references public.profiles(id) on delete cascade,
  price_per_lesson numeric(10,2) not null default 0 check (price_per_lesson >= 0),
  currency text not null default 'USD',
  paid_through date,
  discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  scholarship_name text,
  notes text,
  updated_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(10,2) not null check (amount >= 0),
  currency text not null default 'USD',
  description text not null,
  paid_at timestamptz not null default now(),
  external_reference text,
  created_at timestamptz not null default now()
);

create table public.performance (
  student_id uuid not null references public.profiles(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  attendance_score numeric(5,2) not null default 0 check (attendance_score between 0 and 100),
  homework_score numeric(5,2) not null default 0 check (homework_score between 0 and 100),
  classwork_score numeric(5,2) not null default 0 check (classwork_score between 0 and 100),
  teacher_note text,
  updated_at timestamptz not null default now(),
  primary key (student_id, class_id)
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  description text,
  due_at timestamptz,
  max_points numeric(8,2) not null default 100 check (max_points > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.assignment_submissions (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  status public.submission_status not null default 'todo',
  response_text text,
  file_url text,
  score numeric(8,2),
  feedback text,
  submitted_at timestamptz,
  graded_at timestamptz,
  primary key (assignment_id, student_id)
);

create table public.exam_results (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  title text not null,
  score numeric(5,2) not null check (score between 0 and 100),
  grade text,
  taken_on date not null,
  feedback text,
  created_at timestamptz not null default now()
);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  class_id uuid references public.classes(id) on delete set null,
  title text not null,
  credential_code text unique not null,
  file_url text,
  issued_at timestamptz not null default now()
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  class_id uuid references public.classes(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  body text not null,
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_role_idx on public.profiles(role);
create index classes_teacher_id_idx on public.classes(teacher_id);
create index class_enrollments_student_id_idx on public.class_enrollments(student_id);
create index lessons_class_id_idx on public.lessons(class_id);
create index lessons_starts_at_idx on public.lessons(starts_at);
create index attendance_student_id_idx on public.attendance(student_id);
create index payments_student_id_idx on public.payments(student_id);
create index performance_class_id_idx on public.performance(class_id);
create index assignments_class_id_idx on public.assignments(class_id);
create index assignment_submissions_student_id_idx on public.assignment_submissions(student_id);
create index exam_results_student_id_idx on public.exam_results(student_id);
create index certificates_student_id_idx on public.certificates(student_id);
create index announcements_class_id_idx on public.announcements(class_id);

create schema if not exists private;

create or replace function private.current_user_role()
returns public.user_role
language sql
security definer
stable
set search_path = ''
as $$
  select role from public.profiles
  where id = (select auth.uid()) and (select auth.uid()) is not null
$$;

create or replace function private.is_teacher_of_class(target_class_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    private.current_user_role() = 'admin'
    or exists (
      select 1 from public.classes
      where id = target_class_id and teacher_id = (select auth.uid())
    )
  )
$$;

create or replace function private.is_student_in_class(target_class_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.class_enrollments
    where class_id = target_class_id and student_id = (select auth.uid())
  )
$$;

create or replace function private.can_manage_student(target_student_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    private.current_user_role() = 'admin'
    or exists (
      select 1
      from public.class_enrollments enrollment
      join public.classes c on c.id = enrollment.class_id
      where enrollment.student_id = target_student_id
        and c.teacher_id = (select auth.uid())
    )
  )
$$;

create or replace function private.can_record_attendance(target_lesson_id uuid, target_student_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    private.current_user_role() = 'admin'
    or exists (
      select 1
      from public.lessons l
      join public.classes c on c.id = l.class_id
      join public.class_enrollments e on e.class_id = c.id
      where l.id = target_lesson_id
        and e.student_id = target_student_id
        and c.teacher_id = (select auth.uid())
    )
  )
$$;

create or replace function private.can_submit_assignment(target_assignment_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1
    from public.assignments a
    join public.class_enrollments e on e.class_id = a.class_id
    where a.id = target_assignment_id
      and e.student_id = (select auth.uid())
  )
$$;

revoke all on schema private from public;
grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public;
grant execute on function private.current_user_role() to authenticated;
grant execute on function private.is_teacher_of_class(uuid) to authenticated;
grant execute on function private.is_student_in_class(uuid) to authenticated;
grant execute on function private.can_manage_student(uuid) to authenticated;
grant execute on function private.can_record_attendance(uuid, uuid) to authenticated;
grant execute on function private.can_submit_assignment(uuid) to authenticated;

create or replace function public.protect_student_submission_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.current_user_role() = 'student' then
    if new.student_id <> (select auth.uid())
      or new.status not in ('todo', 'submitted')
      or new.score is not null
      or new.feedback is not null
      or new.graded_at is not null then
      raise exception 'Students cannot set grading fields';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.protect_student_submission_fields() from public, anon, authenticated;
create trigger protect_submission_fields
before insert or update on public.assignment_submissions
for each row execute procedure public.protect_student_submission_fields();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, role, full_name, email, specialty, status)
  values (
    new.id,
    coalesce((new.raw_app_meta_data ->> 'role')::public.user_role, 'student'),
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    new.email,
    nullif(new.raw_user_meta_data ->> 'specialty', ''),
    case when coalesce((new.email_confirmed_at is null), true) then 'invited'::public.user_status else 'active'::public.user_status end
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.class_enrollments enable row level security;
alter table public.lessons enable row level security;
alter table public.attendance enable row level security;
alter table public.billing_accounts enable row level security;
alter table public.payments enable row level security;
alter table public.performance enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.exam_results enable row level security;
alter table public.certificates enable row level security;
alter table public.announcements enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.classes, public.class_enrollments, public.lessons, public.attendance, public.billing_accounts, public.payments, public.performance, public.assignments, public.assignment_submissions, public.exam_results, public.certificates, public.announcements to authenticated;
grant insert, update, delete on public.classes, public.class_enrollments, public.lessons, public.attendance, public.billing_accounts, public.payments, public.performance, public.assignments, public.assignment_submissions, public.exam_results, public.certificates, public.announcements to authenticated;
grant update (full_name, avatar_url, phone, timezone) on public.profiles to authenticated;

create policy "profiles_select_authorized" on public.profiles for select to authenticated
using (id = (select auth.uid()) or private.current_user_role() = 'admin' or private.can_manage_student(id));
create policy "profiles_update_authorized" on public.profiles for update to authenticated
using (id = (select auth.uid()) or private.current_user_role() = 'admin' or private.can_manage_student(id))
with check (id = (select auth.uid()) or private.current_user_role() = 'admin' or private.can_manage_student(id));

create policy "classes_select_members" on public.classes for select to authenticated
using (teacher_id = (select auth.uid()) or private.current_user_role() = 'admin' or private.is_student_in_class(id));
create policy "classes_insert_staff" on public.classes for insert to authenticated
with check (private.current_user_role() = 'admin' or (private.current_user_role() = 'teacher' and teacher_id = (select auth.uid())));
create policy "classes_update_staff" on public.classes for update to authenticated
using (private.is_teacher_of_class(id)) with check (private.is_teacher_of_class(id));
create policy "classes_delete_staff" on public.classes for delete to authenticated using (private.is_teacher_of_class(id));

create policy "enrollments_select_members" on public.class_enrollments for select to authenticated
using (student_id = (select auth.uid()) or private.is_teacher_of_class(class_id));
create policy "enrollments_insert_staff" on public.class_enrollments for insert to authenticated with check (private.is_teacher_of_class(class_id));
create policy "enrollments_update_staff" on public.class_enrollments for update to authenticated using (private.is_teacher_of_class(class_id)) with check (private.is_teacher_of_class(class_id));
create policy "enrollments_delete_staff" on public.class_enrollments for delete to authenticated using (private.is_teacher_of_class(class_id));

create policy "lessons_select_members" on public.lessons for select to authenticated using (private.is_teacher_of_class(class_id) or private.is_student_in_class(class_id));
create policy "lessons_insert_staff" on public.lessons for insert to authenticated with check (private.is_teacher_of_class(class_id));
create policy "lessons_update_staff" on public.lessons for update to authenticated using (private.is_teacher_of_class(class_id)) with check (private.is_teacher_of_class(class_id));
create policy "lessons_delete_staff" on public.lessons for delete to authenticated using (private.is_teacher_of_class(class_id));

create policy "attendance_select_authorized" on public.attendance for select to authenticated
using (student_id = (select auth.uid()) or private.can_manage_student(student_id));
create policy "attendance_insert_staff" on public.attendance for insert to authenticated with check (private.can_record_attendance(lesson_id, student_id));
create policy "attendance_update_staff" on public.attendance for update to authenticated using (private.can_record_attendance(lesson_id, student_id)) with check (private.can_record_attendance(lesson_id, student_id));
create policy "attendance_delete_staff" on public.attendance for delete to authenticated using (private.can_record_attendance(lesson_id, student_id));

create policy "billing_select_authorized" on public.billing_accounts for select to authenticated using (student_id = (select auth.uid()) or private.can_manage_student(student_id));
create policy "billing_insert_staff" on public.billing_accounts for insert to authenticated with check (private.can_manage_student(student_id));
create policy "billing_update_staff" on public.billing_accounts for update to authenticated using (private.can_manage_student(student_id)) with check (private.can_manage_student(student_id));
create policy "billing_delete_admin" on public.billing_accounts for delete to authenticated using (private.current_user_role() = 'admin');

create policy "payments_select_authorized" on public.payments for select to authenticated using (student_id = (select auth.uid()) or private.can_manage_student(student_id));
create policy "payments_insert_staff" on public.payments for insert to authenticated with check (private.can_manage_student(student_id));
create policy "payments_update_admin" on public.payments for update to authenticated using (private.current_user_role() = 'admin') with check (private.current_user_role() = 'admin');
create policy "payments_delete_admin" on public.payments for delete to authenticated using (private.current_user_role() = 'admin');

create policy "performance_select_authorized" on public.performance for select to authenticated using (student_id = (select auth.uid()) or private.can_manage_student(student_id));
create policy "performance_insert_staff" on public.performance for insert to authenticated with check (private.can_manage_student(student_id) and private.is_teacher_of_class(class_id));
create policy "performance_update_staff" on public.performance for update to authenticated using (private.can_manage_student(student_id)) with check (private.can_manage_student(student_id) and private.is_teacher_of_class(class_id));
create policy "performance_delete_staff" on public.performance for delete to authenticated using (private.can_manage_student(student_id));

create policy "assignments_select_members" on public.assignments for select to authenticated using (private.is_teacher_of_class(class_id) or private.is_student_in_class(class_id));
create policy "assignments_insert_staff" on public.assignments for insert to authenticated with check (private.is_teacher_of_class(class_id) and created_by = (select auth.uid()));
create policy "assignments_update_staff" on public.assignments for update to authenticated using (private.is_teacher_of_class(class_id)) with check (private.is_teacher_of_class(class_id));
create policy "assignments_delete_staff" on public.assignments for delete to authenticated using (private.is_teacher_of_class(class_id));

create policy "submissions_select_authorized" on public.assignment_submissions for select to authenticated using (student_id = (select auth.uid()) or private.can_manage_student(student_id));
create policy "submissions_insert_student" on public.assignment_submissions for insert to authenticated with check (student_id = (select auth.uid()) and private.can_submit_assignment(assignment_id));
create policy "submissions_update_authorized" on public.assignment_submissions for update to authenticated using (student_id = (select auth.uid()) or private.can_manage_student(student_id)) with check (student_id = (select auth.uid()) or private.can_manage_student(student_id));
create policy "submissions_delete_authorized" on public.assignment_submissions for delete to authenticated using (student_id = (select auth.uid()) or private.can_manage_student(student_id));

create policy "exam_results_select_authorized" on public.exam_results for select to authenticated using (student_id = (select auth.uid()) or private.can_manage_student(student_id));
create policy "exam_results_insert_staff" on public.exam_results for insert to authenticated with check (private.can_manage_student(student_id));
create policy "exam_results_update_staff" on public.exam_results for update to authenticated using (private.can_manage_student(student_id)) with check (private.can_manage_student(student_id));
create policy "exam_results_delete_staff" on public.exam_results for delete to authenticated using (private.can_manage_student(student_id));

create policy "certificates_select_authorized" on public.certificates for select to authenticated using (student_id = (select auth.uid()) or private.can_manage_student(student_id));
create policy "certificates_insert_staff" on public.certificates for insert to authenticated with check (private.can_manage_student(student_id));
create policy "certificates_update_staff" on public.certificates for update to authenticated using (private.can_manage_student(student_id)) with check (private.can_manage_student(student_id));
create policy "certificates_delete_admin" on public.certificates for delete to authenticated using (private.current_user_role() = 'admin');

create policy "announcements_select_members" on public.announcements for select to authenticated
using (private.current_user_role() = 'admin' or author_id = (select auth.uid()) or class_id is null or private.is_student_in_class(class_id) or private.is_teacher_of_class(class_id));
create policy "announcements_insert_staff" on public.announcements for insert to authenticated
with check ((private.current_user_role() in ('teacher', 'admin')) and author_id = (select auth.uid()) and (class_id is null or private.is_teacher_of_class(class_id)));
create policy "announcements_update_staff" on public.announcements for update to authenticated using (author_id = (select auth.uid()) or private.current_user_role() = 'admin') with check (author_id = (select auth.uid()) or private.current_user_role() = 'admin');
create policy "announcements_delete_staff" on public.announcements for delete to authenticated using (author_id = (select auth.uid()) or private.current_user_role() = 'admin');
