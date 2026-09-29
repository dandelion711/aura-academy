-- Certificate records are immutable snapshots. Public access is exact lookup only.
create function private.certificate_role() returns text language sql stable security definer set search_path = '' as $$
 select role::text from public.profiles where id = auth.uid() and status = 'active'
$$;
revoke all on function private.certificate_role() from public;
grant execute on function private.certificate_role() to authenticated;

create table public.certificate_templates (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(trim(name)) between 1 and 120),
 title text not null check (length(trim(title)) between 1 and 160),
 statement text not null check (length(trim(statement)) between 1 and 2000),
 required_fields text[] not null default '{}',
 created_at timestamptz not null default now(),
 check (cardinality(required_fields) <= 20)
);
insert into public.certificate_templates(id,name,title,statement) values
 ('00000000-0000-4000-8000-000000000001','Course completion','Certificate of Completion','This certifies that the student named below has successfully completed the course of study described in this certificate.');
alter table public.certificate_templates enable row level security;
revoke all on public.certificate_templates from anon, authenticated;
grant select, insert on public.certificate_templates to authenticated;
create policy templates_read on public.certificate_templates for select to authenticated using (private.certificate_role() is not null);
create policy templates_create on public.certificate_templates for insert to authenticated with check (private.certificate_role() in ('teacher','admin'));

create table public.course_grading (
 class_id uuid primary key references public.classes(id) on delete cascade,
 midterm_weight numeric not null default 20 check (midterm_weight between 0 and 100),
 final_weight numeric not null default 40 check (final_weight between 0 and 100),
 performance_weight numeric not null default 40 check (performance_weight between 0 and 100),
 check (midterm_weight + final_weight + performance_weight = 100)
);
create table public.course_assessments (
 class_id uuid not null,
 student_id uuid not null,
 midterm_score numeric(5,2) check (midterm_score between 0 and 100),
 final_score numeric(5,2) check (final_score between 0 and 100),
 performance_score numeric(5,2) check (performance_score between 0 and 100),
 midterm_url text not null default '' check (midterm_url = '' or midterm_url ~ '^https://[^[:space:]]+$'),
 final_url text not null default '' check (final_url = '' or final_url ~ '^https://[^[:space:]]+$'),
 performance_url text not null default '' check (performance_url = '' or performance_url ~ '^https://[^[:space:]]+$'),
 feedback text not null default '' check (length(feedback) <= 4000),
 updated_at timestamptz not null default now(),
 primary key(class_id,student_id),
 foreign key(class_id,student_id) references public.class_enrollments(class_id,student_id) on delete cascade
);
create index course_assessments_student_idx on public.course_assessments(student_id);
alter table public.course_grading enable row level security;
alter table public.course_assessments enable row level security;
revoke all on public.course_grading, public.course_assessments from anon,authenticated;
grant select,insert,update on public.course_grading, public.course_assessments to authenticated;
create policy grading_read on public.course_grading for select to authenticated using
 (private.certificate_role() in ('teacher','admin') or (private.certificate_role()='student' and private.is_student_in_class(class_id)));
create policy grading_insert on public.course_grading for insert to authenticated with check
 (private.certificate_role() in ('teacher','admin') and private.is_teacher_of_class(class_id));
create policy grading_update on public.course_grading for update to authenticated using
 (private.certificate_role() in ('teacher','admin') and private.is_teacher_of_class(class_id)) with check
 (private.certificate_role() in ('teacher','admin') and private.is_teacher_of_class(class_id));
create policy assessment_read on public.course_assessments for select to authenticated using
 (private.certificate_role() in ('teacher','admin') or (private.certificate_role()='student' and student_id=auth.uid()));
create policy assessment_insert on public.course_assessments for insert to authenticated with check
 (private.certificate_role() in ('teacher','admin') and private.is_teacher_of_class(class_id));
create policy assessment_update on public.course_assessments for update to authenticated using
 (private.certificate_role() in ('teacher','admin') and private.is_teacher_of_class(class_id)) with check
 (private.certificate_role() in ('teacher','admin') and private.is_teacher_of_class(class_id));

alter table public.certificates
 add column template_id uuid references public.certificate_templates(id),
 add column verification_token uuid unique default gen_random_uuid(),
 add column language_code text check(language_code ~ '^[A-Z]{3}$'),
 add column document_language text not null default 'English' check(document_language='English'),
 add column details jsonb,
 add column issued_by uuid references public.profiles(id) on delete set null,
 add column issuer jsonb,
 add column revoked_at timestamptz,
 add column revocation_reason text;
create index certificates_template_idx on public.certificates(template_id);
create index certificates_issuer_idx on public.certificates(issued_by);
create index certificates_class_idx on public.certificates(class_id);
-- Existing historical certificates remain readable, without invented metadata or public verification.
drop policy certificates_select_authorized on public.certificates;
drop policy certificates_insert_staff on public.certificates;
drop policy certificates_update_staff on public.certificates;
drop policy certificates_delete_admin on public.certificates;
revoke all on public.certificates from anon,authenticated;
grant select,insert,delete on public.certificates to authenticated;
grant update(revoked_at, revocation_reason) on public.certificates to authenticated;
create policy certificates_read on public.certificates for select to authenticated using
 (private.certificate_role() in ('teacher','admin') or (private.certificate_role()='student' and student_id=auth.uid()));
create policy certificates_issue on public.certificates for insert to authenticated with check
 (private.certificate_role() in ('teacher','admin') and issued_by=auth.uid());
create policy certificates_revoke on public.certificates for update to authenticated using
 (private.certificate_role()='admin') with check (private.certificate_role()='admin');
create policy certificates_erase on public.certificates for delete to authenticated using (private.certificate_role()='admin');

create function private.prepare_certificate() returns trigger language plpgsql security definer set search_path = '' as $$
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
 select * into assessment from public.course_assessments where class_id=new.class_id and student_id=new.student_id for share;
 if not found then raise exception 'Complete all three assessments before issuing a certificate'; end if;
 if assessment.midterm_score is null or assessment.final_score is null or assessment.performance_score is null
 or assessment.midterm_url='' or assessment.final_url='' or assessment.performance_url='' then
 raise exception 'Complete all three assessment scores and links before issuing a certificate'; end if;
 select * into weights from public.course_grading where class_id=new.class_id for share;
 if not found then weights.midterm_weight:=20; weights.final_weight:=40; weights.performance_weight:=40; end if;
 if new.language_code is null or new.language_code !~ '^[A-Z]{3}$' then raise exception 'Use a three-letter course language code'; end if;
 if jsonb_typeof(new.details) is distinct from 'object' or octet_length(new.details::text)>20000 then raise exception 'Certificate information is required'; end if;
 foreach key in array array['course_name','student_name','institution','institution_address','qualification','starts_on','ends_on','hours','issue_place','issuer_position','issuer_email'] || template.required_fields loop
  if length(trim(coalesce(new.details->>key,''))) not between 1 and 2000 then raise exception 'Missing or invalid certificate field: %',key; end if;
 end loop;
 if (new.details->>'ends_on')::date < (new.details->>'starts_on')::date or (new.details->>'ends_on')::date>current_date then raise exception 'The course must be completed before issuing a certificate'; end if;
 if (new.details->>'hours')::numeric <= 0 or (new.details->>'hours')::numeric > 100000 then raise exception 'Study hours must be positive and at most 100000'; end if;
 if new.details->>'issuer_email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Valid issuer contact email required'; end if;
 total:=round((assessment.midterm_score*weights.midterm_weight+assessment.final_score*weights.final_weight+assessment.performance_score*weights.performance_weight)/100,2);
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
 new.details:=new.details || jsonb_build_object('course_name',new.details->>'course_name','template_name',template.name,'statement',template.statement,
 'final_score',total,'midterm_score',assessment.midterm_score,'exam_score',assessment.final_score,'performance_score',assessment.performance_score,
 'midterm_weight',weights.midterm_weight,'final_weight',weights.final_weight,'performance_weight',weights.performance_weight);
 return new;
end $$;
revoke all on function private.prepare_certificate() from public,anon,authenticated;
create trigger prepare_certificate before insert or update of revoked_at,revocation_reason on public.certificates for each row execute function private.prepare_certificate();

-- Narrow public wrappers deliberately bypass RLS for a single exact serial/token.
-- An anonymous caller has no account by design. Do not grant anon USAGE on private:
-- that would expose unrelated existing helpers. Only these explicit endpoints are public.
-- It never exposes profile IDs, student accounts, or private examination links.
create function private.lookup_certificate(lookup text) returns jsonb language sql stable security definer set search_path = '' as $$
 select jsonb_build_object('credential_code',credential_code,'verification_token',verification_token,'title',title,'language_code',language_code,
 'document_language',document_language,'issued_at',issued_at,'details',details,'issuer',issuer,'revoked_at',revoked_at,'revocation_reason',revocation_reason)
 from public.certificates where details is not null and (credential_code=upper(trim(lookup)) or verification_token=case when trim(lookup) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then trim(lookup)::uuid else null end) limit 1
$$;
revoke all on function private.lookup_certificate(text) from public;
revoke all on function private.lookup_certificate(text) from anon,authenticated;
create function public.verify_certificate(lookup text) returns jsonb language sql stable security definer set search_path='' as $$select private.lookup_certificate(lookup)$$;
revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon,authenticated;

create table public.examination_requests (
 id uuid primary key default gen_random_uuid(),
 certificate_id uuid not null references public.certificates(id) on delete cascade,
 requester_name text not null,
 organization text not null,
 email text not null,
 purpose text not null,
 papers text[] not null,
 status text not null default 'pending' check(status in ('pending','reviewing','fulfilled','declined')),
 staff_note text not null default '' check(length(staff_note)<=4000),
 created_at timestamptz not null default now()
);
create index examination_requests_certificate_idx on public.examination_requests(certificate_id);
create index examination_requests_email_idx on public.examination_requests(lower(email),created_at);
alter table public.examination_requests enable row level security;
revoke all on public.examination_requests from anon,authenticated;
grant select on public.examination_requests to authenticated;
grant update(status,staff_note) on public.examination_requests to authenticated;
create policy requests_read on public.examination_requests for select to authenticated using(private.certificate_role() in ('teacher','admin'));
create policy requests_update on public.examination_requests for update to authenticated using(private.certificate_role() in ('teacher','admin')) with check(private.certificate_role() in ('teacher','admin'));
create function private.request_examination_papers(lookup text,requester_name text,organization text,email text,purpose text,papers text[]) returns uuid language plpgsql security definer set search_path='' as $$
declare target uuid; result uuid;
begin
 if length(trim(requester_name)) not between 2 and 120 or length(trim(organization)) not between 2 and 200
 or length(trim(email)) not between 5 and 254 or email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
 or length(trim(purpose)) not between 10 and 2000 or cardinality(papers) not between 1 and 3
 or not papers <@ array['midterm','final','performance']::text[] or array_position(papers,null) is not null
 or requester_name is null or organization is null or email is null or purpose is null or papers is null then raise exception 'Complete all request fields and select examination papers'; end if;
 select id into target from public.certificates where details is not null and revoked_at is null and (credential_code=upper(trim(lookup)) or verification_token=case when trim(lookup) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then trim(lookup)::uuid else null end) for share;
 if target is null then raise exception 'Valid certificate not found'; end if;
 perform pg_advisory_xact_lock(hashtextextended(lower(trim(email)),1));
 if (select count(*) from public.examination_requests r where lower(r.email)=lower(trim(request_examination_papers.email)) and r.created_at>now()-interval '1 hour')>=3 then raise exception 'Request limit reached. Please try again in one hour.'; end if;
 insert into public.examination_requests(certificate_id,requester_name,organization,email,purpose,papers)
 values(target,trim(requester_name),trim(organization),lower(trim(email)),trim(purpose),papers) returning id into result;
 return result;
end $$;
revoke all on function private.request_examination_papers(text,text,text,text,text,text[]) from public;
revoke all on function private.request_examination_papers(text,text,text,text,text,text[]) from anon,authenticated;
create function public.request_examination_papers(lookup text,requester_name text,organization text,email text,purpose text,papers text[]) returns uuid language sql security definer set search_path='' as $$
 select private.request_examination_papers(lookup,requester_name,organization,email,purpose,papers)
$$;
revoke all on function public.request_examination_papers(text,text,text,text,text,text[]) from public;
grant execute on function public.request_examination_papers(text,text,text,text,text,text[]) to anon,authenticated;

-- Historical courses stay visible after completion or enrollment pauses.
create function private.certificate_directory() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor_role text:=private.certificate_role(); course_ids uuid[]; result jsonb;
begin
 if auth.uid() is null or actor_role is null then raise exception 'Active academy account required'; end if;
 select coalesce(array_agg(c.id),'{}'::uuid[]) into course_ids from public.classes c where
 actor_role='admin' or (actor_role='teacher' and private.is_teacher_of_class(c.id)) or
 (actor_role='student' and exists(select 1 from public.class_enrollments e where e.class_id=c.id and e.student_id=auth.uid()));
 select jsonb_build_object(
 'courses',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'language',c.language,'level',c.level,'starts_on',c.starts_on,'ends_on',c.ends_on) order by c.name,c.id) from public.classes c where c.id=any(course_ids)),'[]'::jsonb),
 'enrollments',coalesce((select jsonb_agg(jsonb_build_object('class_id',e.class_id,'student_id',e.student_id) order by e.class_id,e.student_id) from public.class_enrollments e where e.class_id=any(course_ids) and (actor_role<>'student' or e.student_id=auth.uid())),'[]'::jsonb),
 'people',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'full_name',p.full_name) order by p.full_name,p.id) from public.profiles p where exists(select 1 from public.class_enrollments e where e.student_id=p.id and e.class_id=any(course_ids)) and (actor_role<>'student' or p.id=auth.uid())),'[]'::jsonb)
 ) into result; return result;
end $$;
revoke all on function private.certificate_directory() from public,anon;
grant execute on function private.certificate_directory() to authenticated;
create function public.certificate_directory() returns jsonb language sql stable security invoker set search_path='' as $$select private.certificate_directory()$$;
revoke all on function public.certificate_directory() from public,anon;
grant execute on function public.certificate_directory() to authenticated;

create function private.certificate_enrolled(course uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.class_enrollments where class_id=course and student_id=auth.uid())
$$;
revoke all on function private.certificate_enrolled(uuid) from public,anon;
grant execute on function private.certificate_enrolled(uuid) to authenticated;
drop policy grading_read on public.course_grading;
create policy grading_read on public.course_grading for select to authenticated using
 (private.certificate_role() in ('teacher','admin') or (private.certificate_role()='student' and private.certificate_enrolled(class_id)));

-- Keep the original evidence links separate from the publicly verifiable document.
create table public.certificate_evidence (
 id uuid primary key references public.certificates(id) on delete cascade,
 midterm_url text not null,
 final_url text not null,
 performance_url text not null
);
alter table public.certificate_evidence enable row level security;
revoke all on public.certificate_evidence from anon,authenticated;
grant select on public.certificate_evidence to authenticated;
create policy evidence_read on public.certificate_evidence for select to authenticated using
 (private.certificate_role() in ('teacher','admin') or (private.certificate_role()='student' and exists(select 1 from public.certificates c where c.id=certificate_evidence.id and c.student_id=auth.uid())));
create function private.snapshot_certificate_evidence() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or private.certificate_role() not in ('teacher','admin') then raise exception 'Staff access required'; end if;
 insert into public.certificate_evidence(id,midterm_url,final_url,performance_url)
 select new.id,midterm_url,final_url,performance_url from public.course_assessments where class_id=new.class_id and student_id=new.student_id;
 return new;
end $$;
revoke all on function private.snapshot_certificate_evidence() from public,anon,authenticated;
create trigger snapshot_certificate_evidence after insert on public.certificates for each row execute function private.snapshot_certificate_evidence();
