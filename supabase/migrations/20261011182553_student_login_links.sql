-- Raw tokens only leave the Edge Function once; the database stores SHA-256 hashes.
-- Version matches the applied hosted migration.
create table private.student_login_links (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  student_id uuid not null references public.profiles(id) on delete cascade,
  issued_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  revoked_at timestamptz,
  check (expires_at = created_at + interval '168 hours')
);
alter table private.student_login_links enable row level security;
revoke all on private.student_login_links from public, anon, authenticated;
grant usage on schema private to service_role;
grant select, insert, update on private.student_login_links to service_role;
grant select, update(id) on public.profiles to service_role;
create unique index student_login_links_one_pending on private.student_login_links(student_id)
  where consumed_at is null and revoked_at is null;
create index student_login_links_issuer_time on private.student_login_links(issued_by, created_at);
create index student_login_links_student_time on private.student_login_links(student_id, created_at);

-- These invoker functions are service-role-only. Caller IDs come from verified
-- Auth users in the Edge Function, never from the request body.
create function public.issue_student_login_link(p_actor uuid, p_student uuid, p_hash text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_now timestamptz := clock_timestamp(); v_id uuid; v_expires timestamptz;
begin
  perform 1 from public.profiles where id = p_actor and role = 'admin' and status = 'active' for update;
  if not found then raise exception 'admin_required' using errcode = '42501'; end if;
  perform 1 from public.profiles where id = p_student and role = 'student' and status = 'active' for update;
  if not found then raise exception 'student_unavailable' using errcode = '22023'; end if;
  if (select count(*) from private.student_login_links where issued_by = p_actor and created_at > v_now - interval '1 hour') >= 100 then
    raise exception 'issuance_rate_limited' using errcode = 'P0001';
  end if;
  update private.student_login_links set revoked_at = v_now
    where student_id = p_student and consumed_at is null and revoked_at is null;
  insert into private.student_login_links(token_hash, student_id, issued_by, created_at, expires_at)
    values(p_hash, p_student, p_actor, v_now, v_now + interval '168 hours')
    returning id, expires_at into v_id, v_expires;
  return jsonb_build_object('id', v_id, 'expires_at', v_expires);
end $$;

create function public.inspect_student_login_link(p_hash text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_link private.student_login_links%rowtype;
begin
  select * into v_link from private.student_login_links where token_hash = p_hash;
  if not found then return jsonb_build_object('state', 'invalid'); end if;
  if v_link.consumed_at is not null then return jsonb_build_object('state', 'used'); end if;
  if v_link.revoked_at is not null then return jsonb_build_object('state', 'revoked'); end if;
  if v_link.expires_at <= clock_timestamp() then return jsonb_build_object('state', 'expired'); end if;
  if not exists(select 1 from public.profiles where id = v_link.student_id and role = 'student' and status = 'active') then
    return jsonb_build_object('state', 'unavailable');
  end if;
  return jsonb_build_object('state', 'valid', 'expires_at', v_link.expires_at);
end $$;

create function public.consume_student_login_link(p_hash text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_link private.student_login_links%rowtype; v_result jsonb;
begin
  -- The row lock and timestamp update happen in one transaction. Only one
  -- concurrent caller receives the student ID and is allowed to create a session.
  select * into v_link from private.student_login_links where token_hash = p_hash for update;
  if not found then return jsonb_build_object('state', 'invalid'); end if;
  v_result := public.inspect_student_login_link(p_hash);
  if v_result->>'state' <> 'valid' then return v_result; end if;
  update private.student_login_links set consumed_at = clock_timestamp() where id = v_link.id;
  return jsonb_build_object('state', 'valid', 'student_id', v_link.student_id);
end $$;

create function public.revoke_student_login_link(p_actor uuid, p_id uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if not exists(select 1 from public.profiles where id = p_actor and role = 'admin' and status = 'active') then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  update private.student_login_links set revoked_at = clock_timestamp()
    where id = p_id and consumed_at is null and revoked_at is null;
  return found;
end $$;

revoke all on function public.issue_student_login_link(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.inspect_student_login_link(text) from public,anon,authenticated;
revoke all on function public.consume_student_login_link(text) from public,anon,authenticated;
revoke all on function public.revoke_student_login_link(uuid,uuid) from public,anon,authenticated;
grant execute on function public.issue_student_login_link(uuid,uuid,text) to service_role;
grant execute on function public.inspect_student_login_link(text) to service_role;
grant execute on function public.consume_student_login_link(text) to service_role;
grant execute on function public.revoke_student_login_link(uuid,uuid) to service_role;
