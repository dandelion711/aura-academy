-- Platform integration: retain the existing minute cadence and private job
-- credential, but do not boot media workers when there is nothing to reconcile.
-- Open exams qualify even before expiry runs, so cron ordering cannot skip them.
do $migration$
declare media_job bigint;
begin
  select jobid into strict media_job from cron.job
    where jobname = 'live-exam-media-cleanup';
  perform cron.alter_job(
    job_id := media_job,
    command := $command$
      select net.http_post(
        url := config.url,
        headers := jsonb_build_object('Content-Type','application/json','x-exam-job',config.token),
        body := '{"action":"maintenance"}'::jsonb
      )
      from private.exam_job_config config
      where exists (
        select 1 from private.live_exams
        where cleanup_pending or payload->>'status' = 'open'
      );
    $command$
  );
end;
$migration$;
