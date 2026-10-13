-- Incomplete setup forms are private to their creator, even from other administrators.
create table public.cohort_setup_drafts (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null check (
    (jsonb_typeof(payload) = 'object' and payload->>'schemaVersion' = '1'
    and jsonb_typeof(payload->'draft') = 'object' and payload->'draft'->>'id' = id::text
    and octet_length(payload::text) <= 1048576) is true
  ),
  step integer not null check (step between 0 and 4),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default now()
);
create index cohort_setup_drafts_owner_updated_idx on public.cohort_setup_drafts(owner_id, updated_at desc);
alter table public.cohort_setup_drafts enable row level security;
revoke all on public.cohort_setup_drafts from public, anon, authenticated;
grant select, insert, update, delete on public.cohort_setup_drafts to authenticated;
grant all on public.cohort_setup_drafts to service_role;
create policy cohort_setup_drafts_read on public.cohort_setup_drafts for select to authenticated
  using (owner_id = (select auth.uid()));
create policy cohort_setup_drafts_insert on public.cohort_setup_drafts for insert to authenticated
  with check (owner_id = (select auth.uid()) and exists (
    select 1 from public.profiles where id = (select auth.uid()) and status = 'active' and role in ('admin', 'teacher')
  ));
create policy cohort_setup_drafts_update on public.cohort_setup_drafts for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and exists (
    select 1 from public.profiles where id = (select auth.uid()) and status = 'active' and role in ('admin', 'teacher')
  ));
create policy cohort_setup_drafts_delete on public.cohort_setup_drafts for delete to authenticated
  using (owner_id = (select auth.uid()));

-- The private trigger needs to inspect completed courses, which clients cannot read directly.
create function private.guard_cohort_setup_draft() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.id::text, 431));
  if tg_op = 'UPDATE' and (new.owner_id <> old.owner_id or new.id <> old.id) then
    raise exception 'Draft ownership cannot be changed';
  end if;
  if exists (select 1 from private.course_platform_records where kind = 'courses' and id = new.id::text) then
    raise exception 'This cohort has already been created. Return to cohorts to open it.';
  end if;
  new.updated_at := clock_timestamp();
  return new;
end $$;
revoke all on function private.guard_cohort_setup_draft() from public, anon, authenticated;
create trigger guard_cohort_setup_draft before insert or update on public.cohort_setup_drafts
  for each row execute function private.guard_cohort_setup_draft();

-- Optimistic versions prevent a resumed setup in a second tab overwriting newer edits.
create function public.save_cohort_setup_draft(p_owner uuid, p_id uuid, p_payload jsonb, p_step integer, p_version bigint)
returns bigint language plpgsql security invoker set search_path = '' as $$
declare saved_version bigint;
begin
  if p_owner is distinct from (select auth.uid()) then raise exception 'Sign in to the account that started this setup.'; end if;
  if p_version = 0 then
    insert into public.cohort_setup_drafts(id, owner_id, payload, step)
      values (p_id, p_owner, p_payload, p_step) returning version into saved_version;
  else
    update public.cohort_setup_drafts set payload = p_payload, step = p_step, version = version + 1
      where id = p_id and owner_id = p_owner and version = p_version returning version into saved_version;
    if saved_version is null then raise exception 'This setup changed in another session. Reopen cohort setup to recover the latest draft.'; end if;
  end if;
  return saved_version;
end $$;
revoke all on function public.save_cohort_setup_draft(uuid,uuid,jsonb,integer,bigint) from public, anon;
grant execute on function public.save_cohort_setup_draft(uuid,uuid,jsonb,integer,bigint) to authenticated;

-- Completion and cleanup commit together, including when the client loses the apply response.
create function private.complete_cohort_setup_draft() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return new; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.id, 431));
  delete from public.cohort_setup_drafts where id = new.id::uuid;
  return new;
end $$;
revoke all on function private.complete_cohort_setup_draft() from public, anon, authenticated;
create trigger complete_cohort_setup_draft after insert on private.course_platform_records
  for each row when (new.kind = 'courses') execute function private.complete_cohort_setup_draft();
