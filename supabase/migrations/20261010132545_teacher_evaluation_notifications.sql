-- New exam uploads create a durable request in the student's inbox. Historical
-- records retain the visibility established by the evaluation migration; no backfill.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
 check (kind in ('announcement','monthly_report','homework','payment','teacher_evaluation'));

create function private.notify_teacher_evaluation_required() returns trigger
language plpgsql security definer set search_path='' as $$
declare exam text; pending boolean; event text; course_name text;
begin
 if auth.uid() is null or private.certificate_role() is null then return new; end if;
 if private.certificate_role() not in ('teacher','admin') then return new; end if;
 select name into course_name from public.classes where id=new.class_id;
 foreach exam in array array['midterm','final'] loop
  event := 'teacher-evaluation/' || new.class_id || '/' || exam;
  pending := case exam
   when 'midterm' then new.midterm_evaluation_required and (new.midterm_score is not null or new.midterm_url<>'')
   else new.final_evaluation_required and (new.final_score is not null or new.final_url<>'') end
   and not exists(select 1 from public.teacher_evaluations e where
     e.class_id=new.class_id and e.student_id=new.student_id and e.component=exam);
  if pending and exists(select 1 from public.profiles where id=new.student_id and role='student' and status='active') then
   insert into public.notifications(recipient_id,kind,event_key,title,body,target)
   values(new.student_id,'teacher_evaluation',event,'Please evaluate your teacher',
    'Complete the teacher evaluation to view your exam result.',
    jsonb_build_object('view','performance','cohort',new.class_id,'evaluation',exam,'course_name',course_name))
   on conflict(recipient_id,event_key) do update set
    resolved_at=null,read_at=null,created_at=now(),target=excluded.target
    where public.notifications.resolved_at is not null;
  else
   update public.notifications set resolved_at=now()
    where recipient_id=new.student_id and event_key=event and resolved_at is null;
  end if;
 end loop;
 return new;
end $$;
revoke all on function private.notify_teacher_evaluation_required() from public,anon,authenticated;
create trigger notify_teacher_evaluation_required after insert or update on public.course_assessments
 for each row execute function private.notify_teacher_evaluation_required();

-- Serialize completion with exam edits so a concurrent edit cannot reactivate
-- a request after its evaluation has been submitted. RLS still validates INSERT.
create function private.lock_teacher_evaluation_assessment() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or new.student_id<>auth.uid() or private.certificate_role() is distinct from 'student' then
  return new;
 end if;
 perform 1 from public.course_assessments
  where class_id=new.class_id and student_id=new.student_id for update;
 return new;
end $$;
revoke all on function private.lock_teacher_evaluation_assessment() from public,anon,authenticated;
create trigger lock_teacher_evaluation_assessment before insert on public.teacher_evaluations
 for each row execute function private.lock_teacher_evaluation_assessment();

create function private.resolve_teacher_evaluation_notification() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or new.student_id<>auth.uid() or private.certificate_role() is distinct from 'student' then
  return new;
 end if;
 update public.notifications set resolved_at=now()
 where recipient_id=new.student_id
 and event_key='teacher-evaluation/' || new.class_id || '/' || new.component
 and resolved_at is null;
 return new;
end $$;
revoke all on function private.resolve_teacher_evaluation_notification() from public,anon,authenticated;
create trigger resolve_teacher_evaluation_notification after insert on public.teacher_evaluations
 for each row execute function private.resolve_teacher_evaluation_notification();
