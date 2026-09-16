-- Only the authenticated command service maps the caller's filtered records.
create function public.course_portal_identities(p_ids text[]) returns jsonb
language sql immutable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(id,private.course_platform_uuid(id)), '{}'::jsonb)
 from unnest(p_ids) id;
$$;
revoke all on function public.course_portal_identities(text[]) from public,anon,authenticated;
grant execute on function public.course_portal_identities(text[]) to service_role;

