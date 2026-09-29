-- The original portal already has an index on certificates.class_id.
drop index if exists public.certificates_class_idx;

-- Evaluate the authenticated identity once per statement while preserving
-- the student-owned and staff role checks of the first certificate migration.
drop policy assessment_read on public.course_assessments;
create policy assessment_read on public.course_assessments for select to authenticated using
 (private.certificate_role() in ('teacher','admin') or (private.certificate_role()='student' and student_id=(select auth.uid())));

drop policy certificates_read on public.certificates;
create policy certificates_read on public.certificates for select to authenticated using
 (private.certificate_role() in ('teacher','admin') or (private.certificate_role()='student' and student_id=(select auth.uid())));

drop policy certificates_issue on public.certificates;
create policy certificates_issue on public.certificates for insert to authenticated with check
 (private.certificate_role() in ('teacher','admin') and issued_by=(select auth.uid()));

drop policy evidence_read on public.certificate_evidence;
create policy evidence_read on public.certificate_evidence for select to authenticated using
 (private.certificate_role() in ('teacher','admin') or (private.certificate_role()='student' and exists(select 1 from public.certificates c where c.id=certificate_evidence.id and c.student_id=(select auth.uid()))));
