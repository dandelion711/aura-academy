-- Assigned teachers may correct past lessons, including completed registers.
-- Keep the existing authorization, review token, audit and replacement transaction.
create or replace function public.preview_lesson_cancellation(p_lesson uuid,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare l public.lessons; c public.classes; replacement record; result jsonb;
begin
  l:=private.check_lesson_cancellation(p_lesson);
  if length(btrim(coalesce(p_reason,'')))=0 then raise exception 'Enter a cancellation reason'; end if;
  if l.status='cancelled' then raise exception 'Only lessons that have not been cancelled can be cancelled and replaced'; end if;
  select * into c from public.classes where id=l.class_id;
  if c.status='archived' then raise exception 'Archived cohorts cannot be extended'; end if;
  if c.ends_on is null then raise exception 'An administrator must set a cohort end date before adding replacement lessons'; end if;
  if l.subject_schedule_slot_id is null then raise exception 'An administrator must add a dated teaching plan before replacing this lesson'; end if;
  select * into replacement from private.next_makeup(l.class_subject_id,c.ends_on);
  if not found then raise exception 'No eligible replacement within three years. Ask an administrator to extend the teaching plan or teacher assignment'; end if;
  result:=jsonb_build_object('lesson_id',l.id,'old_starts_at',l.starts_at,'old_ends_on',c.ends_on,
    'new_ends_on',replacement.ends_on,'replacement',to_jsonb(replacement),'reason',btrim(p_reason));
  return result||jsonb_build_object('token',md5(result::text));
end $$;
