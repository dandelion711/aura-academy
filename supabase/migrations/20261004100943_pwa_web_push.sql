-- Opt-in delivery of existing inbox notices. No historical notices are replayed.
create table public.web_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique check (length(endpoint) <= 2048),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  locale text not null default 'en' check (locale in ('en','ru')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index web_push_subscriptions_user_idx on public.web_push_subscriptions(user_id);
alter table public.web_push_subscriptions enable row level security;
revoke all on public.web_push_subscriptions from public, anon, authenticated;
grant select, delete on public.web_push_subscriptions to authenticated;
grant all on public.web_push_subscriptions to service_role;
create policy web_push_read_own on public.web_push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy web_push_delete_own on public.web_push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

create table private.web_push_jobs (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.web_push_subscriptions(id) on delete cascade,
  notification_id uuid not null references public.notifications(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','sending','delivered','failed','skipped')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  lease uuid,
  last_error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique(subscription_id,notification_id)
);
create index web_push_jobs_ready_idx on private.web_push_jobs(next_attempt_at)
  where status in ('pending','sending');
create index web_push_jobs_notification_idx on private.web_push_jobs(notification_id);
alter table private.web_push_jobs enable row level security;
revoke all on private.web_push_jobs from public, anon, authenticated;
grant all on private.web_push_jobs to service_role;

-- Derives ownership from authenticated identity, and checks the caller's expected
-- identity to prevent an async browser operation from subscribing another account.
create function public.register_web_push(p_user_id uuid,p_endpoint text,p_p256dh text,p_auth text,p_locale text default 'en')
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
    or p_locale is null or p_locale not in ('en','ru')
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

create function public.unregister_web_push(p_endpoint text) returns void
language sql security invoker set search_path='' as $$
  delete from public.web_push_subscriptions where endpoint=p_endpoint and user_id=auth.uid();
$$;
revoke all on function public.unregister_web_push(text) from public,anon;
grant execute on function public.unregister_web_push(text) to authenticated;

create function private.enqueue_web_push() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.read_at is not null or new.resolved_at is not null then return new; end if;
  -- Resolved notices may reactivate, but each device receives an identity at most once.
  if tg_op='UPDATE' then
    if old.resolved_at is null then return new; end if;
  end if;
  insert into private.web_push_jobs(subscription_id,notification_id)
    select s.id,new.id from public.web_push_subscriptions s
    join public.profiles p on p.id=s.user_id and p.status='active'
    where s.user_id=new.recipient_id
    on conflict(subscription_id,notification_id) do nothing;
  return new;
end $$;
revoke all on function private.enqueue_web_push() from public,anon,authenticated;
create trigger notifications_enqueue_web_push after insert or update of resolved_at on public.notifications
  for each row execute function private.enqueue_web_push();

-- Only the service worker on the server can claim or acknowledge deliveries.
-- SKIP LOCKED and a renewable identity make concurrent invocations safe.
create function public.claim_web_push_jobs(p_limit integer default 20) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_result jsonb;
begin
  delete from private.web_push_jobs where completed_at<now()-interval '7 days';
  update private.web_push_jobs j set status='skipped',completed_at=now(),lease=null
    where j.status in ('pending','sending') and (
      j.created_at<now()-interval '1 day' or j.attempts>=5 and j.next_attempt_at<=now() or not exists (
        select 1 from public.notifications n
        join public.web_push_subscriptions s on s.id=j.subscription_id and s.user_id=n.recipient_id
        join public.profiles p on p.id=s.user_id and p.status='active'
        where n.id=j.notification_id and n.read_at is null and n.resolved_at is null
      )
    );
  with ready as (
    select id from private.web_push_jobs where status in ('pending','sending')
      and next_attempt_at<=now() and attempts<5
      order by next_attempt_at,id for update skip locked limit greatest(1,least(coalesce(p_limit,20),50))
  ), claimed as (
    update private.web_push_jobs j set status='sending',attempts=j.attempts+1,
      lease=gen_random_uuid(),next_attempt_at=now()+interval '5 minutes'
      from ready r where r.id=j.id returning j.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',j.id,'lease',j.lease,'subscription_id',s.id,'notification_id',n.id,
    'endpoint',s.endpoint,'keys',jsonb_build_object('p256dh',s.p256dh,'auth',s.auth),
    'locale',s.locale,'target',n.target
  )),'[]'::jsonb) into v_result from claimed j
  join public.web_push_subscriptions s on s.id=j.subscription_id
  join public.notifications n on n.id=j.notification_id;
  return v_result;
end $$;
revoke all on function public.claim_web_push_jobs(integer) from public,anon,authenticated;
grant execute on function public.claim_web_push_jobs(integer) to service_role;

create function public.finish_web_push_job(p_id uuid,p_lease uuid,p_result text,p_error text default null)
returns void language plpgsql security definer set search_path='' as $$
declare v_job private.web_push_jobs;
begin
  select * into v_job from private.web_push_jobs where id=p_id and lease=p_lease and status='sending' for update;
  if not found then return; end if;
  if p_result='expired' then
    delete from public.web_push_subscriptions where id=v_job.subscription_id;
  elsif p_result in ('delivered','failed','skipped') then
    update private.web_push_jobs set status=p_result,completed_at=now(),lease=null,last_error=left(p_error,100) where id=p_id;
  elsif p_result='retry' then
    update private.web_push_jobs set status=case when attempts>=5 then 'failed' else 'pending' end,
      completed_at=case when attempts>=5 then now() else null end,lease=null,last_error=left(p_error,100),
      next_attempt_at=now()+make_interval(secs=>least(3600,30*power(2,attempts)::integer)) where id=p_id;
  else raise exception 'Invalid delivery result'; end if;
end $$;
revoke all on function public.finish_web_push_job(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.finish_web_push_job(uuid,uuid,text,text) to service_role;

-- Platform integration: activation is opt-in through Vault, not hardcoded secrets.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
create function private.request_web_push_delivery() returns void
language plpgsql security definer set search_path='' as $$
declare v_url text; v_token text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name='aura_web_push_project_url' limit 1;
  select decrypted_secret into v_token from vault.decrypted_secrets where name='aura_web_push_job_token' limit 1;
  if v_url is null or v_token is null then return; end if;
  if v_url !~ '^https://[a-z0-9]+[.]supabase[.]co$' then raise exception 'Invalid push project URL'; end if;
  perform net.http_post(url:=v_url||'/functions/v1/web-push',
    headers:=jsonb_build_object('Content-Type','application/json','x-web-push-token',v_token),
    body:='{}'::jsonb,timeout_milliseconds:=60000);
end $$;
revoke all on function private.request_web_push_delivery() from public,anon,authenticated;
select cron.schedule('aura-web-push-minute','* * * * *','select private.request_web_push_delivery()');
