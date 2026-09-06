-- Keep the first email used to sign in while mirroring the active Auth email.
-- Passwords remain exclusively in Supabase Auth and are never stored in public tables.
alter table public.profiles
add column original_email text;

update public.profiles
set original_email = lower(email)
where original_email is null;

alter table public.profiles
alter column original_email set not null;

comment on column public.profiles.original_email is
  'Immutable first email/login for this account. The email column stores the current login.';

create or replace function private.preserve_original_profile_email()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.original_email := old.original_email;
  return new;
end;
$$;

revoke execute on function private.preserve_original_profile_email()
from public, anon, authenticated;

create trigger preserve_original_profile_email
before update of original_email on public.profiles
for each row execute procedure private.preserve_original_profile_email();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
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
    coalesce((new.raw_app_meta_data ->> 'role')::public.user_role, 'student'),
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

create or replace function private.sync_profile_login_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null and new.email is distinct from old.email then
    update public.profiles
    set email = lower(new.email), updated_at = now()
    where id = new.id;
  end if;
  return new;
end;
$$;

revoke execute on function private.sync_profile_login_email()
from public, anon, authenticated;

create trigger sync_profile_login_email
after update of email on auth.users
for each row
when (new.email is distinct from old.email)
execute procedure private.sync_profile_login_email();
