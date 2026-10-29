-- Accept the Chinese UI preference without changing endpoint ownership or access.
alter table public.web_push_subscriptions drop constraint web_push_subscriptions_locale_check;
alter table public.web_push_subscriptions add constraint web_push_subscriptions_locale_check
  check (locale in ('en','ru','zh'));

create or replace function public.register_web_push(p_user_id uuid,p_endpoint text,p_p256dh text,p_auth text,p_locale text default 'en')
returns uuid language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_id uuid;
begin
  if v_user is null or v_user is distinct from p_user_id or not exists(
    select 1 from public.profiles where id=v_user and status='active'
  ) then raise exception 'An active account is required'; end if;
  if p_endpoint is null or length(p_endpoint)>2048 or p_endpoint !~
    '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|([a-z0-9-]+[.])?push[.]apple[.]com)/[^[:space:]#]+$'
    or p_p256dh is null or p_p256dh !~ '^[A-Za-z0-9_-]{87}$'
    or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{22}$'
    or p_locale is null or p_locale not in ('en','ru','zh')
    then raise exception 'Invalid push subscription'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text,1));
  if exists(select 1 from public.web_push_subscriptions where endpoint=p_endpoint and user_id<>v_user)
    then raise exception 'This device belongs to another account'; end if;
  if not exists(select 1 from public.web_push_subscriptions where endpoint=p_endpoint) and
    (select count(*) from public.web_push_subscriptions where user_id=v_user)>=10
    then raise exception 'Too many notification devices'; end if;
  insert into public.web_push_subscriptions(user_id,endpoint,p256dh,auth,locale)
    values(v_user,p_endpoint,p_p256dh,p_auth,p_locale)
    on conflict(endpoint) do update set p256dh=excluded.p256dh,auth=excluded.auth,locale=excluded.locale,updated_at=now()
    where public.web_push_subscriptions.user_id=v_user returning id into v_id;
  if v_id is null then raise exception 'This device belongs to another account'; end if;
  return v_id;
end $$;
revoke all on function public.register_web_push(uuid,text,text,text,text) from public,anon;
grant execute on function public.register_web_push(uuid,text,text,text,text) to authenticated;
