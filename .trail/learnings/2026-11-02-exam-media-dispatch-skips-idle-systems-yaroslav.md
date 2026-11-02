---
title: Exam media dispatch skips idle systems while preserving reconciliation
author: Yaroslav
date: 2026-11-02
branch: main
touches:
  - supabase/migrations/20261102031317_gate_idle_exam_media_cleanup.sql
  - scripts/test-exam-cleanup-dispatch.mjs
---

## Decided
The owner approved implementing the compute follow-up. Alter only the existing live-exam-media-cleanup job command, locating it by name; retain its ID, active state, minute cadence and private credential. Invoke media maintenance only while an exam is open or cleanup_pending. Leave SQL expiry, retention, provider handler and retry acknowledgement unchanged. The standalone PGlite test executes the real migrated SQL against recording cron/pg_net shims and verifies empty/scheduled suppression, open and pending dispatch, expiry ordering, retry, acknowledgement, multi-room single invocation and existing authentication header.
## Tried and ruled out
Browser-only cleanup is insufficient when tabs close or access changes. Do not disable minute reconciliation during active exams or schedule per-exam transient jobs. Full legacy SQL test runner currently stops at the pre-existing October 30 migration because its bootstrap lacks the cron schema; use the dedicated dispatch integration test and report that limitation. Trail lexical overlaps against earlier measurement/UI/stage-one warnings do not describe a behavioral conflict: stage two is already authorized, no permissions change, no new LiveKit provisioning, and no performance or billing improvement is claimed from fixtures alone.
## Watch out
The local test records HTTP dispatch, not actual provider removal. Verify live job configuration and idle zero-row cron runs after applying the migration, and continue to distinguish deployed backend from unshipped frontend. Concurrent glass edits are outside this task.
