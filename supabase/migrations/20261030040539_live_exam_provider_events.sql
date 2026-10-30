create function public.live_exam_provider_event(p_id uuid,p_event_id text,p_code text,p_actor uuid default null) returns void language sql security definer set search_path='' as $$
 insert into private.live_exam_events(id,exam_id,actor,source,level,code)
 select md5(p_event_id)::uuid,id,p_actor,'session','info',left(p_code,100) from private.live_exams where id=p_id
 on conflict(id) do nothing
$$;
revoke all on function public.live_exam_provider_event(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.live_exam_provider_event(uuid,text,text,uuid) to service_role;
