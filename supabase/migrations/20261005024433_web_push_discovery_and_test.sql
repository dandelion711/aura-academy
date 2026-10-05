-- Only this public key is discoverable by browsers; private configuration remains
-- behind the separate service-role-only RPC.
create function public.get_web_push_public_key() returns text
language plpgsql security definer set search_path='' as $$
declare v_key text;
begin
  select decrypted_secret into v_key from vault.decrypted_secrets
    where name='aura_web_push_public_key';
  return v_key;
end $$;
revoke all on function public.get_web_push_public_key() from public;
grant execute on function public.get_web_push_public_key() to anon, authenticated;

alter table public.web_push_subscriptions add column last_test_at timestamptz;
create function public.claim_web_push_test(p_endpoint text) returns boolean
language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles where id=auth.uid() and status='active'
  ) then return false; end if;
  update public.web_push_subscriptions set last_test_at=now()
    where endpoint=p_endpoint and user_id=auth.uid()
      and (last_test_at is null or last_test_at < now()-interval '1 minute')
    returning id into v_id;
  return v_id is not null;
end $$;
revoke all on function public.claim_web_push_test(text) from public, anon;
grant execute on function public.claim_web_push_test(text) to authenticated;
