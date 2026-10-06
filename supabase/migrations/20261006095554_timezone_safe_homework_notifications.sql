-- Keep a UTC/offset instant in notification data so each browser can render its own zone.
-- Push messages use the subject without a date: a device timezone is unavailable on the server.
create or replace function private.notify_homework_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare lesson public.lessons; v_subject text;
begin
  if tg_op = 'UPDATE' and (new.lesson_id <> old.lesson_id or new.student_id <> old.student_id) then raise exception 'Homework identity cannot be changed'; end if;
  if tg_op = 'UPDATE' then new.notification_revision := old.notification_revision; else new.notification_revision := 0; end if;
  if auth.uid() is null or (tg_op = 'INSERT' and new.status = 'completed' and new.updated_by is null) then return new; end if; -- Generated registers are silent.
  select * into lesson from public.lessons where id = new.lesson_id;
  if not private.is_teacher_of_subject(lesson.class_subject_id)
    or not exists(select 1 from public.profiles where id = auth.uid() and status = 'active') then raise exception 'Not authorized to update homework'; end if;
  if not exists(select 1 from public.class_enrollments where class_id = lesson.class_id and student_id = new.student_id) then raise exception 'Student is not enrolled in this cohort'; end if;
  new.updated_by := auth.uid(); new.updated_at := now();
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  if tg_op = 'INSERT' and new.status = 'completed' then return new; end if;
  new.notification_revision := new.notification_revision + 1;
  update public.notifications set resolved_at = now() where recipient_id = new.student_id and kind = 'homework'
    and target->>'lesson' = new.lesson_id::text and resolved_at is null;
  if new.status <> 'completed' and lesson.status <> 'cancelled' then
    select s.name into v_subject from public.class_subjects cs join public.subjects s on s.id = cs.subject_id where cs.id = lesson.class_subject_id;
    insert into public.notifications(recipient_id, kind, event_key, title, body, target)
    values(new.student_id, 'homework', 'homework:' || new.lesson_id || ':' || new.notification_revision,
      case new.status when 'not_assigned' then 'No homework assigned' when 'poor' then 'Homework needs improvement' else 'Homework not completed' end,
      coalesce(v_subject, lesson.title),
      jsonb_build_object('view', 'assignments', 'lesson', new.lesson_id,
        'lesson_starts_at', lesson.starts_at, 'lesson_subject', coalesce(v_subject, lesson.title))) on conflict(recipient_id, event_key) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.notify_homework_change() from public, anon, authenticated;

-- Repair existing generated homework messages while retaining their identities/read state.
-- The web-push update trigger watches resolved_at, so this does not resend old messages.
update public.notifications n
set body = coalesce(s.name, l.title),
    target = n.target || jsonb_build_object(
      'lesson_starts_at', l.starts_at,
      'lesson_subject', coalesce(s.name, l.title))
from public.lessons l
left join public.class_subjects cs on cs.id = l.class_subject_id
left join public.subjects s on s.id = cs.subject_id
where n.kind = 'homework' and n.target->>'lesson' = l.id::text;
