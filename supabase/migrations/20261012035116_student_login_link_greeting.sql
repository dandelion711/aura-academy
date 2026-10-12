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
    from public.profiles where id = v_link.student_id and role = 'student' and status = 'active';
  if not found then return jsonb_build_object('state', 'unavailable'); end if;
  return jsonb_strip_nulls(jsonb_build_object('state', 'valid', 'expires_at', v_link.expires_at, 'display_name', v_name));
end $$;

revoke all on function public.inspect_student_login_link(text) from public,anon,authenticated;
grant execute on function public.inspect_student_login_link(text) to service_role;
