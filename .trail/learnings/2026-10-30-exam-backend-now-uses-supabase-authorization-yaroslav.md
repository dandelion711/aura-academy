---
title: Exam backend now uses Supabase authorization and LiveKit Cloud
author: Yaroslav
date: 2026-10-30
branch: main
touches:
  - package-lock.json
  - package.json
  - src/components/exams/ExamScheduler.tsx
  - src/components/exams/ExamWorkspace.tsx
  - src/components/exams/StudentExamSetup.tsx
  - src/components/exams/shared.tsx
  - src/lib/exams/local-store.ts
  - supabase/config.toml
  - docs/live-exam-backend.md
  - src/components/exams/ExamMedia.tsx
---

## Decided
The user explicitly commenced stage two, superseding the stage-one restriction against backend wiring. Supabase private exam tables and authorized RPCs now own live schedules, rosters and logs; demo data stays local. The existing Frankfurt LiveKit project was connected after explicit approval to create a separate backend API key and store its credentials in Supabase secrets. Existing key and billing plan remain unchanged. Four migrations and the exam-media Edge Function were deployed; signed webhook and expiry/media cleanup cron jobs are configured.
## Tried and ruled out
Do not treat the previous local store as an authorization boundary. Students publish camera only; staff subscribe only; all access comes from current active profiles and cohort membership or explicit student invitation. Do not commit credentials or promise unlimited free video: the free project quota does not cover the full requested monthly usage. Closing SQL state alone does not kill provider sessions; cleanup revokes issued identities and deletes rooms.
## Watch out
Runtime checks are still left to the owner. Deployment/configuration observations do not prove device streaming. Frontend changes have not been published. There are concurrent unrelated portal/PWA edits; stage only exam changes. LiveKit Cloud revocation cutoff must be within 60 seconds of provider time. Self-hosted token revocation differs. Structured logs record codes and actor/source/times, not arbitrary console text/stacks. Backend closure and provider cleanup are eventually consistent at one-minute cadence; provider outages delay removal. See docs/live-exam-backend.md.
