-- Teacher credentials share the existing single-use token gate. Only active admins may issue them.
alter table private.student_login_links
  add column recipient_role text not null default 'student'
  check (recipient_role in ('student', 'teacher'));

create function public.issue_teacher_login_link(p_actor uuid, p_teacher uuid, p_hash text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_now timestamptz := clock_timestamp(); v_id uuid; v_expires timestamptz;
begin
  perform 1 from public.profiles where id = p_actor and role = 'admin' and status = 'active' for update;
  if not found then raise exception 'admin_required' using errcode = '42501'; end if;
  perform 1 from public.profiles where id = p_teacher and role = 'teacher' and status = 'active' for update;
  if not found then raise exception 'teacher_unavailable' using errcode = '22023'; end if;
  if (select count(*) from private.student_login_links where issued_by = p_actor and created_at > v_now - interval '1 hour') >= 100 then
    raise exception 'issuance_rate_limited' using errcode = 'P0001';
  end if;
  update private.student_login_links set revoked_at = v_now
    where student_id = p_teacher and consumed_at is null and revoked_at is null;
  insert into private.student_login_links(token_hash, student_id, issued_by, created_at, expires_at, recipient_role)
    values(p_hash, p_teacher, p_actor, v_now, v_now + interval '168 hours', 'teacher')
    returning id, expires_at into v_id, v_expires;
  return jsonb_build_object('id', v_id, 'expires_at', v_expires);
end $$;

-- Possession of an unused login credential permits a minimal personal greeting.
-- Terminal links reveal no profile data; public clients still cannot call the RPC.
create or replace function public.inspect_student_login_link(p_hash text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_link private.student_login_links%rowtype; v_name text;
begin
  select * into v_link from private.student_login_links where token_hash = p_hash;
  if not found then return jsonb_build_object('state', 'invalid'); end if;
  if v_link.consumed_at is not null then return jsonb_build_object('state', 'used'); end if;
  if v_link.revoked_at is not null then return jsonb_build_object('state', 'revoked'); end if;
  if v_link.expires_at <= clock_timestamp() then return jsonb_build_object('state', 'expired'); end if;
  select nullif(left(btrim(full_name), 120), '') into v_name
    from public.profiles where id = v_link.student_id and role::text = v_link.recipient_role and status = 'active';
  if not found then return jsonb_build_object('state', 'unavailable'); end if;
  return jsonb_strip_nulls(jsonb_build_object('state', 'valid', 'expires_at', v_link.expires_at, 'display_name', v_name));
end $$;

revoke all on function public.inspect_student_login_link(text) from public,anon,authenticated;
grant execute on function public.inspect_student_login_link(text) to service_role;

revoke all on function public.issue_teacher_login_link(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.issue_teacher_login_link(uuid,uuid,text) to service_role;
