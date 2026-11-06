-- Certificate issuance is independent of teacher-evaluation completion.
-- Keep prepare_certificate validation, authorization, grade snapshots, and the
-- evaluation locks on direct assessment/evidence reads unchanged.
drop trigger if exists require_evaluation_before_certificate on public.certificates;
drop function if exists private.require_evaluation_before_certificate();
