-- Keep profiles aligned with the trusted role written by the account-management
-- Edge Function. The previous trigger defaulted any missing role metadata to
-- student, which made newly provisioned teachers appear in the student list.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_role public.user_role;
begin
  requested_role := case
    when new.raw_app_meta_data ->> 'role' in ('student', 'teacher', 'admin')
      then (new.raw_app_meta_data ->> 'role')::public.user_role
    else 'student'::public.user_role
  end;

  insert into public.profiles (
    id,
    role,
    full_name,
    email,
    original_email,
    specialty,
    status
  )
  values (
    new.id,
    requested_role,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    lower(new.email),
    lower(new.email),
    nullif(new.raw_user_meta_data ->> 'specialty', ''),
    case
      when coalesce((new.email_confirmed_at is null), true)
        then 'invited'::public.user_status
      else 'active'::public.user_status
    end
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user()
from public, anon, authenticated;

-- Repair records created while the old trigger was active. App metadata is
-- service-role-only, so it is safe to use as the source of truth here.
update public.profiles as profile
set role = (auth_user.raw_app_meta_data ->> 'role')::public.user_role,
    status = case
      when profile.status = 'invited'::public.user_status
        and auth_user.email_confirmed_at is not null
        then 'active'::public.user_status
      else profile.status
    end,
    updated_at = now()
from auth.users as auth_user
where profile.id = auth_user.id
  and auth_user.raw_app_meta_data ->> 'role' in ('student', 'teacher', 'admin')
  and profile.role is distinct from (auth_user.raw_app_meta_data ->> 'role')::public.user_role;
