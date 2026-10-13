-- Credential verification can replace the browser session. Local logout must
-- also invalidate the same-account cookie associated with the previous session.
-- Cookie possession additionally authorizes revoking only that credential, even
-- when the expired source session cannot refresh. It grants no access to data.
create policy pwa_handoffs_backend_access on private.pwa_session_handoffs
  for all to service_role using (true) with check (true);

create or replace function public.manage_pwa_handoff(
  p_action text, p_hash text default null, p_user uuid default null,
  p_source uuid default null, p_retry_hash text default null,
  p_claim uuid default null, p_receipt text default null, p_target uuid default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_now timestamptz := clock_timestamp(); v_row private.pwa_session_handoffs%rowtype; v_claim uuid;
begin
  if p_action in ('issue', 'status', 'revoke') then
    if not private.pwa_session_live(p_user, p_source) then
      return jsonb_build_object('state', 'unavailable');
    end if;
    -- Serializes issuance, account switching, and source logout without locking Auth tables.
    perform pg_advisory_xact_lock(hashtextextended(p_source::text, 0));
    if p_action = 'revoke' then
      update private.pwa_session_handoffs set revoked_at = v_now, receipt = null
        where user_id = p_user and (source_session_id = p_source or token_hash = p_hash);
      return jsonb_build_object('state', 'revoked');
    elsif p_action = 'issue' then
      delete from private.pwa_session_handoffs where expires_at < v_now - interval '1 day';
      -- Receipts only exist for the bounded recovery window.
      update private.pwa_session_handoffs set receipt = null
        where completed_at < v_now - interval '15 minutes' and receipt is not null;
      if (select count(*) from private.pwa_session_handoffs
          where source_session_id = p_source and created_at > v_now - interval '1 hour') >= 10 then
        return jsonb_build_object('state', 'rate_limited');
      end if;
      update private.pwa_session_handoffs set revoked_at = v_now
        where source_session_id = p_source and completed_at is null and revoked_at is null;
      insert into private.pwa_session_handoffs(token_hash, user_id, source_session_id, created_at, expires_at)
        values (p_hash, p_user, p_source, v_now, v_now + interval '24 hours') returning * into v_row;
      return jsonb_build_object('state', 'ready', 'expires_at', v_row.expires_at);
    end if;
  end if;
  select * into v_row from private.pwa_session_handoffs where token_hash = p_hash for update;
  if not found then return jsonb_build_object('state', 'missing'); end if;
  if p_action = 'invalidate' then
    update private.pwa_session_handoffs set revoked_at = v_now, receipt = null where token_hash = p_hash;
    return jsonb_build_object('state', 'revoked');
  end if;
  if v_row.revoked_at is not null or v_row.expires_at <= v_now
    or not private.pwa_session_live(v_row.user_id, v_row.source_session_id) then
    return jsonb_build_object('state', 'unavailable');
  end if;
  if p_action = 'status' then
    if v_row.user_id = p_user and v_row.source_session_id = p_source
      and v_row.retry_hash is null and v_row.expires_at > v_now + interval '5 minutes' then
      return jsonb_build_object('state', 'ready', 'expires_at', v_row.expires_at);
    end if;
    return jsonb_build_object('state', 'used');
  end if;
  if p_retry_hash is null or p_retry_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('state', 'invalid');
  end if;
  if v_row.retry_hash is not null and v_row.retry_hash <> p_retry_hash then
    return jsonb_build_object('state', 'used');
  end if;
  if p_action = 'claim' then
    if v_row.completed_at is not null then
      if v_row.completed_at > v_now - interval '15 minutes' and v_row.receipt is not null
        and private.pwa_session_live(v_row.user_id, v_row.target_session_id) then
        return jsonb_build_object('state', 'complete', 'receipt', v_row.receipt);
      end if;
      return jsonb_build_object('state', 'used');
    end if;
    if v_row.lease_until > v_now then return jsonb_build_object('state', 'pending'); end if;
    if v_row.attempts >= 3 then return jsonb_build_object('state', 'unavailable'); end if;
    v_claim := gen_random_uuid();
    update private.pwa_session_handoffs set retry_hash = p_retry_hash, claim_id = v_claim,
      lease_until = v_now + interval '60 seconds', attempts = attempts + 1 where token_hash = p_hash;
    return jsonb_build_object('state', 'claimed', 'user_id', v_row.user_id, 'claim_id', v_claim);
  elsif p_action = 'complete' then
    if v_row.claim_id is distinct from p_claim or p_claim is null or v_row.retry_hash is distinct from p_retry_hash or v_row.completed_at is not null
      or not private.pwa_session_live(v_row.user_id, p_target) or p_target = v_row.source_session_id
      or p_receipt is null or length(p_receipt) > 16384 then
      return jsonb_build_object('state', 'invalid');
    end if;
    update private.pwa_session_handoffs set completed_at = v_now, target_session_id = p_target,
      receipt = p_receipt, lease_until = null where token_hash = p_hash;
    return jsonb_build_object('state', 'complete');
  elsif p_action = 'release' then
    if v_row.claim_id = p_claim and v_row.completed_at is null then
      update private.pwa_session_handoffs set lease_until = v_now where token_hash = p_hash;
    end if;
    return jsonb_build_object('state', 'released');
  end if;
  return jsonb_build_object('state', 'invalid');
end $$;
revoke all on function public.manage_pwa_handoff(text, text, uuid, uuid, text, uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function public.manage_pwa_handoff(text, text, uuid, uuid, text, uuid, text, uuid)
  to service_role;
