-- Device test sends are restricted to active teachers, including direct RPC calls.
create or replace function public.claim_web_push_test(p_endpoint text) returns boolean
language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles where id=auth.uid() and status='active' and role='teacher'
  ) then return false; end if;
  update public.web_push_subscriptions set last_test_at=now()
    where endpoint=p_endpoint and user_id=auth.uid()
      and (last_test_at is null or last_test_at < now()-interval '1 minute')
    returning id into v_id;
  return v_id is not null;
end $$;
revoke all on function public.claim_web_push_test(text) from public, anon;
grant execute on function public.claim_web_push_test(text) to authenticated;
