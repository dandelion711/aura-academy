# Live Video Exam Feature — Removal Record

**Removed:** December 5, 2026  
**Scope:** Live video-proctored exam prototype only. The existing certificate and cohort assessment system (Midterm/Final exam scores, teacher evaluation gating, and examination-paper requests) is separate and unchanged.

## What happened

Between October 30 and November 2, 2026, a live video-proctored exam feature was prototyped in two stages:

1. **Stage 1 (Oct 30, 2026):** Local-only UI for scheduling cohort exams, guided student camera setup, and a staff monitoring workspace backed by browser local storage.
2. **Stage 2 (Oct 30 – Nov 2, 2026):** Backend integration using private Supabase tables and RPCs, two minute-level `pg_cron` jobs (`live-exam-expiry` and `live-exam-media-cleanup`), an `exam-media` Supabase Edge Function, and a Frankfurt LiveKit Cloud project for camera-only student publishing and staff spectating.

## Why it was removed

- **Never shipped or end-to-end validated:** Zero live exams were ever scheduled or run in production (`private.live_exams`, `private.live_exam_events`, and `private.live_exam_grants` all had 0 rows at teardown).
- **Cost & infrastructure mismatch:** The free LiveKit Cloud tier could not cover the target monthly video workload at zero running cost.
- **Maintenance friction:** The unshipped feature added idle background cron dispatches (later gated on Nov 2), lingering TypeScript errors in unshipped components, and ongoing branch-isolation overhead whenever releasing unrelated portal updates.

## What was deleted

1. **Application code (Nov 14, 2026, commits `b920130` and `3b19e5b`):** Removed exam UI components, portal entry points, local store, `livekit-client` dependency, Edge Function source, migrations, and test scripts from `main`.
2. **Git branch & leftover folders (Dec 5, 2026):**
   - Deleted the isolated `codex/exams` branch both locally and on GitHub (`origin/codex/exams`).
   - Removed leftover empty `src/components/exams/` and `src/lib/exams/` directories.
3. **Documentation & Trail learnings (Dec 5, 2026):**
   - Removed all 6 live-exam Trail learning files and scrubbed all remaining live-exam mentions from `docs/` and `.trail/learnings/`, leaving this file as the sole record.
4. **Deployed Supabase production resources (Dec 5, 2026, project `vwazzlonsewdakxmqirg`):**
   - Unscheduled `live-exam-expiry` and `live-exam-media-cleanup` cron jobs.
   - Dropped database functions: `public.live_exam_api`, `public.live_exam_cleanup`, `public.live_exam_provider_event`, `public.live_exam_system_event`, `public.portal_live_exam_list`, `public.exam_job_check`, and `private.exam_staff`.
   - Dropped database tables: `private.live_exam_events`, `private.live_exam_grants`, `private.live_exams`, and `private.exam_job_config`.
   - Deleted the `exam-media` Edge Function.
   - Unset Edge Function secrets: `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `LIVEKIT_URL`.

## External follow-up (LiveKit Cloud)

Supabase no longer holds LiveKit credentials or the webhook endpoint. If you want to finish external cleanup in the Frankfurt LiveKit Cloud dashboard, revoke the `"Aura exam backend"` API key and delete the `/functions/v1/exam-media/webhook` webhook entry.
