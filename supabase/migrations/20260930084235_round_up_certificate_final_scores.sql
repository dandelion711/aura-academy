-- Round the weighted cohort score to the nearest whole number, with half ties up.
create or replace function private.prepare_certificate() returns trigger language plpgsql security definer set search_path = '' as $$
declare
 template public.certificate_templates%rowtype;
 assessment public.course_assessments%rowtype;
 weights public.course_grading%rowtype;
 person public.profiles%rowtype;
 course public.classes%rowtype;
 key text;
 total numeric;
 code text;
begin
 if auth.uid() is null or private.certificate_role() not in ('teacher','admin') then raise exception 'Staff access required'; end if;
 if tg_op='UPDATE' then
  if private.certificate_role()<>'admin' then raise exception 'Only administrators can revoke certificates'; end if;
  if old.revoked_at is not null then raise exception 'This certificate is already revoked'; end if;
  if new.revoked_at is null or length(trim(coalesce(new.revocation_reason,''))) not between 1 and 1000 then raise exception 'A revocation reason is required'; end if;
  new.revoked_at:=now(); return new;
 end if;
 if not private.is_teacher_of_class(new.class_id) then raise exception 'You must teach this course to issue its certificates'; end if;
 if not exists(select 1 from public.class_enrollments where class_id=new.class_id and student_id=new.student_id) then raise exception 'Student is not enrolled in this course'; end if;
 select * into template from public.certificate_templates where id=new.template_id;
 if not found then raise exception 'Select a certificate template'; end if;
 select * into person from public.profiles where id=auth.uid();
 select * into course from public.classes where id=new.class_id;
 if course.status='draft' then raise exception 'Draft courses cannot receive certificates'; end if;
 select * into assessment from public.course_assessments where class_id=new.class_id and student_id=new.student_id for share;
 if not found then raise exception 'Complete all three assessments before issuing a certificate'; end if;
 if assessment.midterm_score is null or assessment.final_score is null or assessment.performance_score is null then
 raise exception 'Complete all three assessment scores before issuing a certificate'; end if;
 select * into weights from public.course_grading where class_id=new.class_id for share;
 if not found then weights.midterm_weight:=20; weights.final_weight:=40; weights.performance_weight:=40; end if;
 if new.language_code is null or not exists(select 1 from private.certificate_languages l where l.code=new.language_code) then raise exception 'Choose a language from the ISO 639-1 list'; end if;
 if jsonb_typeof(new.details) is distinct from 'object' or octet_length(new.details::text)>20000 then raise exception 'Certificate information is required'; end if;
 foreach key in array array['course_name','student_name','awarding_organization','qualification','starts_on','ends_on','hours','issue_date','issuer_position','issuer_email'] || template.required_fields loop
  if length(trim(coalesce(new.details->>key,''))) not between 1 and 2000 then raise exception 'Missing or invalid certificate field: %',key; end if;
 end loop;
 if (new.details->>'ends_on')::date < (new.details->>'starts_on')::date or (new.details->>'ends_on')::date>current_date then raise exception 'The course must be completed before issuing a certificate'; end if;
 if (new.details->>'issue_date')::date < (new.details->>'ends_on')::date or (new.details->>'issue_date')::date > current_date then raise exception 'Issue date must follow course completion and cannot be in the future'; end if;
 if (new.details->>'hours')::numeric <= 0 or (new.details->>'hours')::numeric > 100000 then raise exception 'Study hours must be positive and at most 100000'; end if;
 if new.details->>'issuer_email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Valid issuer contact email required'; end if;
 total:=round((assessment.midterm_score*weights.midterm_weight+assessment.final_score*weights.final_weight+assessment.performance_score*weights.performance_weight)/100);
 loop
  code:=chr(65+floor(random()*26)::integer)||chr(65+floor(random()*26)::integer)||'-'||new.language_code||'-'||lpad(floor(random()*100000)::integer::text,5,'0');
  -- Serialize each candidate to protect the uniqueness check against concurrent issues.
  perform pg_advisory_xact_lock(hashtextextended(code,0));
  exit when not exists(select 1 from public.certificates where credential_code=code);
 end loop;
 new.credential_code:=code; new.verification_token:=gen_random_uuid(); new.issued_at:=now();
 new.issued_by:=auth.uid(); new.revoked_at:=null; new.revocation_reason:=null; new.file_url:=null;
 new.title:=template.title; new.document_language:='English';
 new.issuer:=jsonb_build_object('name',person.full_name,'email',new.details->>'issuer_email','phone',coalesce(new.details->>'issuer_phone',''),'position',new.details->>'issuer_position');
 new.details:=(new.details - 'institution' - 'institution_address' - 'issue_place') || jsonb_build_object('course_name',new.details->>'course_name','template_name',template.name,'statement',template.statement,
 'final_score',total,'midterm_score',assessment.midterm_score,'exam_score',assessment.final_score,'performance_score',assessment.performance_score,
 'midterm_weight',weights.midterm_weight,'final_weight',weights.final_weight,'performance_weight',weights.performance_weight);
 return new;
end $$;
