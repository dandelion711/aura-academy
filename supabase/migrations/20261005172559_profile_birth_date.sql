alter table public.profiles
add column birth_date date
constraint profiles_birth_date_valid check (
  birth_date >= date '0001-01-01' and birth_date <= current_date
);

comment on column public.profiles.birth_date is 'Optional date of birth entered in profile settings.';

-- Existing profile policies permit self updates and administrator updates.
-- Only this additional column is editable; roles and account status stay protected.
grant update (birth_date) on public.profiles to authenticated;

create function private.validate_profile_details()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.full_name := btrim(new.full_name);
  if new.full_name is null or new.full_name = '' then
    raise exception 'Name is required.' using errcode = '22023';
  end if;
  if char_length(new.full_name) > 200 then
    raise exception 'Name must contain at most 200 characters.' using errcode = '22023';
  end if;
  return new;
end;
$$;

revoke execute on function private.validate_profile_details() from public, anon, authenticated;

create trigger validate_profile_details
before update of full_name, birth_date on public.profiles
for each row execute function private.validate_profile_details();
