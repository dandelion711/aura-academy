// Exercise the actual migration command without live HTTP or production data.
// Cron and pg_net are recording shims; provider execution is not simulated.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
try {
  await db.exec(`
    create schema private; create schema cron; create schema net;
    create table private.exam_job_config(url text, token text);
    insert into private.exam_job_config values ('https://example.invalid/exam-media','fixture');
    create table private.live_exams(id int primary key, payload jsonb, cleanup_pending boolean default false);
    create table cron.job(jobid bigint primary key,jobname text,command text,schedule text,active boolean);
    insert into cron.job values (7,'live-exam-media-cleanup','old','* * * * *',true),
      (6,'live-exam-expiry','expiry remains','* * * * *',true);
    create function cron.alter_job(job_id bigint,command text) returns void language sql as
      $$update cron.job set command=$2 where jobid=$1$$;
    create table net.requests(id serial, url text, headers jsonb, body jsonb);
    create function net.http_post(url text,headers jsonb,body jsonb) returns bigint language sql as
      $$insert into net.requests(url,headers,body) values ($1,$2,$3) returning id::bigint$$;
  `);
  const migration = readFileSync(
    "supabase/migrations/20261102031914_gate_idle_exam_media_cleanup.sql",
    "utf8",
  );
  await db.exec(migration);
  const job = (await db.query("select * from cron.job where jobid=7")).rows[0];
  assert.equal(job.schedule, "* * * * *");
  assert.equal(job.active, true);
  assert.equal(
    (await db.query("select command from cron.job where jobid=6")).rows[0].command,
    "expiry remains",
  );
  const dispatch = async (expected) => {
    await db.exec("truncate net.requests");
    await db.exec(job.command);
    assert.equal((await db.query("select count(*)::int n from net.requests")).rows[0].n, expected);
  };
  await dispatch(0); // Empty system.
  await db.exec(`insert into private.live_exams values (1,'{"status":"scheduled"}',false)`);
  await dispatch(0);
  await db.exec(`update private.live_exams set payload='{"status":"open"}' where id=1`);
  await dispatch(1); // Includes overdue open exams before expiry runs.
  const request = (await db.query("select * from net.requests")).rows[0];
  assert.equal(request.headers["x-exam-job"], "fixture");
  assert.deepEqual(request.body, { action: "maintenance" });
  await db.exec(
    `update private.live_exams set payload='{"status":"ended"}',cleanup_pending=true where id=1`,
  );
  await dispatch(1); // Expiry ran first / browser closed.
  await dispatch(1); // Provider failure left the durable queue pending.
  await db.exec("update private.live_exams set cleanup_pending=false");
  await dispatch(0); // Successful acknowledgement stops retries.
  await db.exec(
    `insert into private.live_exams values (2,'{"status":"cancelled"}',true),(3,'{"status":"open"}',false)`,
  );
  await dispatch(1); // One invocation handles all eligible rooms, not one per row.
  await db.exec(migration); // Safe to reapply without changing job identity/cadence.
  assert.equal((await db.query("select count(*)::int n from cron.job")).rows[0].n, 2);
  console.log(
    "Exam cleanup dispatch passed: idle, scheduled, open, expiry order, retry, acknowledgement, multiple rooms, credentials and cadence",
  );
} finally {
  await db.close();
}
