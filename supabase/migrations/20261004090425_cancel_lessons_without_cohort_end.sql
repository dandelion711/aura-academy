-- Cancellation does not require an ending date; open-ended cohorts stay open-ended.
create or replace function public.preview_lesson_cancellation(p_lesson uuid,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare l public.lessons; c public.classes; replacement record; result jsonb; search_after date;
begin
  l:=private.check_lesson_cancellation(p_lesson);
  if length(btrim(coalesce(p_reason,'')))=0 then raise exception 'Enter a cancellation reason'; end if;
  if l.status='cancelled' then raise exception 'Only lessons that have not been cancelled can be cancelled and replaced'; end if;
  select * into c from public.classes where id=l.class_id;
  if c.status='archived' then raise exception 'Archived cohorts cannot be extended'; end if;
  if l.subject_schedule_slot_id is null then raise exception 'An administrator must add a dated teaching plan before replacing this lesson'; end if;
  -- An open-ended cohort uses its subject's last saved lesson, never a forced end date.
  select coalesce(c.ends_on,greatest(
    (now() at time zone coalesce(source.timezone,'Asia/Dubai'))::date,
    (select max((existing.starts_at at time zone coalesce(slot.timezone,'Asia/Dubai'))::date)
      from public.lessons existing
      left join public.subject_schedule_slots slot on slot.id=existing.subject_schedule_slot_id
      where existing.class_subject_id=l.class_subject_id and existing.status<>'cancelled')
  )) into search_after from public.subject_schedule_slots source where source.id=l.subject_schedule_slot_id;
  select * into replacement from private.next_makeup(l.class_subject_id,search_after);
  if not found then raise exception 'No eligible replacement within three years. Ask an administrator to extend the teaching plan or teacher assignment'; end if;
  result:=jsonb_build_object('lesson_id',l.id,'old_starts_at',l.starts_at,'old_ends_on',c.ends_on,
    'new_ends_on',case when c.ends_on is null then null else replacement.ends_on end,'replacement',to_jsonb(replacement),'reason',btrim(p_reason));
  return result||jsonb_build_object('token',md5(result::text));
end $$;
