---
title: Exam UI stage one uses local storage and camera preview only
author: Yaroslav
date: 2026-10-30
branch: main
touches:
  - src/components/portal/StaffPortal.tsx
  - src/components/portal/StudentPortal.tsx
  - docs/live-exam-stage-one.md
  - src/components/exams/ExamScheduler.tsx
  - src/components/exams/ExamWorkspace.tsx
  - src/components/exams/StudentExamSetup.tsx
  - src/components/exams/exams.css
  - src/components/exams/shared.tsx
  - src/lib/exams/local-store.ts
---

## Decided
The owner requested a complete exam UI first, with external service wiring reserved for step two and runtime checks left to them. Staff schedule cohort exams with roster overrides, 60–90 minute duration and selectable 720p/1080p at 20/30 FPS. Same-cohort teachers can view the local workspace; students enter guided setup from Overview. Local camera preview is explicit and never labeled a broadcast. Records expire after 30 days on local access. Target usage is ten exams/month, at most three concurrently, Europe/Russia, with zero running cost requested.
## Tried and ruled out
Do not provision LiveKit, mutate Supabase, or claim device-to-device video, centralized errors, automatic transport reconnect or server retention in stage one. Do not enable camera setup in a staff student preview. Keep existing portal glass and display identity behavior.
## Watch out
Local storage is not a security boundary and only synchronizes this browser/origin. Staff can choose additional students only from the directory already available to their portal. Stage two needs authorization, cross-cohort lookup, shared state, centralized diagnostics, real stream health and provider cost feasibility. No build, typecheck, lint or runtime checks were run at the owner's request. Follow the review route in docs/live-exam-stage-one.md.
