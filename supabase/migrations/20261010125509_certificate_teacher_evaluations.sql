-- Historical uploads keep their existing visibility; newly recorded midterms require evaluation.
alter table public.course_assessments
 add column midterm_evaluation_required boolean not null default false,
 add column final_evaluation_required boolean not null default false,
 add column midterm_evaluation_waiver_confirmed boolean not null default true;
-- Empty midterms in existing assessment rows have not been uploaded yet.
update public.course_assessments set midterm_evaluation_required=true, midterm_evaluation_waiver_confirmed=false
 where midterm_score is null and midterm_url='';
alter table public.course_assessments alter column midterm_evaluation_required set default true;
alter table public.course_assessments alter column midterm_evaluation_waiver_confirmed set default false;

create table public.teacher_evaluations (
 class_id uuid not null,
 student_id uuid not null,
 component text not null check (component in ('midterm','final')),
 attitude numeric not null check (attitude between 0 and 20 and attitude=trunc(attitude)),
 content numeric not null check (content between 0 and 20 and content=trunc(content)),
 methodology numeric not null check (methodology between 0 and 40 and methodology=trunc(methodology)),
 results numeric not null check (results between 0 and 20 and results=trunc(results)),
 liked text not null default '' check (length(liked)<=4000),
 improvements text not null default '' check (length(improvements)<=4000),
 submitted_at timestamptz not null default now(),
 primary key(class_id,student_id,component),
 foreign key(class_id,student_id) references public.course_assessments(class_id,student_id) on delete cascade
);
create index teacher_evaluations_student_idx on public.teacher_evaluations(student_id);
alter table public.teacher_evaluations enable row level security;
revoke all on public.teacher_evaluations from public,anon,authenticated;
grant select on public.teacher_evaluations to authenticated;
grant insert(class_id,student_id,component,attitude,content,methodology,results,liked,improvements) on public.teacher_evaluations to authenticated;

-- These private helpers intentionally read the protected tables without invoking their
-- policies recursively. Every entry point verifies the active academy identity.
create function private.exam_evaluation_unlocked(course uuid, student uuid, exam text)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and private.certificate_role() is not null
 and (private.certificate_role() in ('teacher','admin') or student=auth.uid())
 and exists(select 1 from public.course_assessments a where a.class_id=course and a.student_id=student
 and (case exam when 'midterm' then not a.midterm_evaluation_required
 when 'final' then not a.final_evaluation_required else false end
 or exists(select 1 from public.teacher_evaluations e where e.class_id=course and e.student_id=student and e.component=exam)))
$$;
revoke all on function private.exam_evaluation_unlocked(uuid,uuid,text) from public,anon;
grant execute on function private.exam_evaluation_unlocked(uuid,uuid,text) to authenticated;

create function private.can_submit_teacher_evaluation(course uuid, student uuid, exam text)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and student=auth.uid() and private.certificate_role()='student'
 and exists(select 1 from public.course_assessments a where a.class_id=course and a.student_id=student
 and case exam
 when 'midterm' then a.midterm_evaluation_required and (a.midterm_score is not null or a.midterm_url<>'')
 when 'final' then a.final_evaluation_required and (a.final_score is not null or a.final_url<>'')
 else false end)
$$;
revoke all on function private.can_submit_teacher_evaluation(uuid,uuid,text) from public,anon;
grant execute on function private.can_submit_teacher_evaluation(uuid,uuid,text) to authenticated;
create policy teacher_evaluation_read on public.teacher_evaluations for select to authenticated using
 (private.certificate_role()='admin' or
 (private.certificate_role()='teacher' and private.is_teacher_of_class(class_id)) or
 (private.certificate_role()='student' and student_id=(select auth.uid())));
create policy teacher_evaluation_insert on public.teacher_evaluations for insert to authenticated
 with check(private.can_submit_teacher_evaluation(class_id,student_id,component));

create function private.validate_exam_evaluation_waiver() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if private.certificate_role()='teacher' and not new.midterm_evaluation_required
 and (new.midterm_score is not null or new.midterm_url<>'')
 and not new.midterm_evaluation_waiver_confirmed then
  raise exception 'Confirm administrator approval before disabling the midterm evaluation requirement';
 end if;
 return new;
end $$;
revoke all on function private.validate_exam_evaluation_waiver() from public,anon,authenticated;
create trigger validate_exam_evaluation_waiver before insert or update on public.course_assessments
 for each row execute function private.validate_exam_evaluation_waiver();

-- Raw rows cannot reveal either exam (or shared feedback) while a requirement is pending.
-- The student RPC below returns the other, unlocked components individually.
drop policy assessment_read on public.course_assessments;
create policy assessment_read on public.course_assessments for select to authenticated using
 (private.certificate_role() in ('teacher','admin') or
 (private.certificate_role()='student' and student_id=(select auth.uid())
 and private.exam_evaluation_unlocked(class_id,student_id,'midterm')
 and private.exam_evaluation_unlocked(class_id,student_id,'final')));

create function private.student_course_assessments(p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or private.certificate_role() is distinct from 'student' then
  raise exception 'Active student account required';
 end if;
 select coalesce(jsonb_agg(record order by class_id,student_id),'[]'::jsonb) into result from (
  select a.class_id,a.student_id,
   (to_jsonb(a) - 'updated_at' - 'midterm_evaluation_waiver_confirmed') || jsonb_build_object(
    'class_name',(select name from public.classes c where c.id=a.class_id),
    'midterm_score',case when m.unlocked then a.midterm_score else null end,
    'midterm_url',case when m.unlocked then a.midterm_url else '' end,
    'final_score',case when f.unlocked then a.final_score else null end,
    'final_url',case when f.unlocked then a.final_url else '' end,
    'feedback',case when m.unlocked and f.unlocked then a.feedback else '' end,
    'midterm_available',a.midterm_score is not null or a.midterm_url<>'',
    'final_available',a.final_score is not null or a.final_url<>'',
    'midterm_evaluation_completed',exists(select 1 from public.teacher_evaluations e where e.class_id=a.class_id and e.student_id=a.student_id and e.component='midterm'),
    'final_evaluation_completed',exists(select 1 from public.teacher_evaluations e where e.class_id=a.class_id and e.student_id=a.student_id and e.component='final')
   ) as record
  from public.course_assessments a
  cross join lateral (select private.exam_evaluation_unlocked(a.class_id,a.student_id,'midterm') as unlocked) m
  cross join lateral (select private.exam_evaluation_unlocked(a.class_id,a.student_id,'final') as unlocked) f
  where a.student_id=auth.uid()
  order by a.class_id,a.student_id limit 500 offset greatest(coalesce(p_offset,0),0)
 ) records;
 return result;
end $$;
revoke all on function private.student_course_assessments(integer) from public,anon;
grant execute on function private.student_course_assessments(integer) to authenticated;
create function public.student_course_assessments(p_offset integer default 0) returns jsonb
language sql stable security invoker set search_path='' as $$select private.student_course_assessments(p_offset)$$;
revoke all on function public.student_course_assessments(integer) from public,anon;
grant execute on function public.student_course_assessments(integer) to authenticated;

-- Issued evidence is another route to the original links, so apply the same rule.
drop policy evidence_read on public.certificate_evidence;
create policy evidence_read on public.certificate_evidence for select to authenticated using
 (private.certificate_role() in ('teacher','admin') or
 (private.certificate_role()='student' and exists(select 1 from public.certificates c
 where c.id=certificate_evidence.id and c.student_id=(select auth.uid())
 and private.exam_evaluation_unlocked(c.class_id,c.student_id,'midterm')
 and private.exam_evaluation_unlocked(c.class_id,c.student_id,'final'))));

-- Certificates contain public score snapshots. Do not publish pending exam results there.
create function private.require_evaluation_before_certificate() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if not private.exam_evaluation_unlocked(new.class_id,new.student_id,'midterm')
 or not private.exam_evaluation_unlocked(new.class_id,new.student_id,'final') then
  raise exception 'The student must complete required teacher evaluations before certificate issuance';
 end if;
 return new;
end $$;
revoke all on function private.require_evaluation_before_certificate() from public,anon,authenticated;
create trigger require_evaluation_before_certificate before insert on public.certificates
 for each row execute function private.require_evaluation_before_certificate();
