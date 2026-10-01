-- The certificate portal owns assessment scores and document links through
-- course_assessments. No current application workflow uses exam_results.
-- Refuse cleanup if another environment still has legacy data. The lock keeps
-- a concurrent writer from adding results between the check and the drop.
do $$
begin
  lock table public.exam_results in access exclusive mode;
  if exists (select 1 from public.exam_results) then
    raise exception 'Legacy exam_results contains data. Review and preserve it before cleanup.';
  end if;
end $$;

-- RESTRICT also refuses removal if an unexpected dependent object exists.
drop table public.exam_results restrict;
