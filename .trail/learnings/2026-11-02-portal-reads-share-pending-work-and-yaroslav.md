---
title: Portal reads share pending work and refresh on bounded freshness
author: Yaroslav
date: 2026-11-02
branch: main
touches:
  - src/context/NotificationProvider.tsx
  - src/components/portal/StudentPortal.tsx
  - src/lib/course-platform/api.ts
  - src/lib/portal-api.ts
  - src/lib/in-flight-read.ts
  - src/lib/portal-freshness.ts
  - scripts/test-learning-portals.mjs
---

## Decided
The owner approved implementing the compute follow-up. Student navigation now reuses loaded workspace data without changing deferred detail-code navigation. Notification polling remains each visible minute; global invalidation is freshness-gated to 30 seconds for focus and five minutes for unchanged timer polls. Relevant notification changes and visible reconnects stay immediate. Course and staff-homework loaders share only pending same-access-token requests, clone per-consumer results, and detach pending reads before/after writes so follow-up reads cannot reuse pre-save state. There is no settled-result cache. The backend conditional exam dispatch was deployed separately as migration 20261102031914 and verified with a zero-row idle cron run.
## Tried and ruled out
Do not remove all fallback/focus refreshes: coursework and access can change without notifications. Five-minute fallback instead of one-minute is deliberate and documented. Do not cache a completed history or reuse reads across accounts/token rotation. Retain staff mutation-revision and cancellation reconciliation. Existing browser fixtures required explicit application-origin English seeding and current WidgetBoundary loading/retry selectors. Trail lexical matches against stage-one/media, deferred navigation and cached measurement caveats are not semantic conflicts; preserve those behaviors and explain overrides in commits.
## Watch out
576 unit tests, production build, student navigation/reconnect and teacher/admin homework browser scenarios passed. Full typecheck retains pre-existing ExamMedia maxBitrate and StudentExamSetup unused VideoOff errors. The legacy SQL runner fails at the existing exam migration for absent cron bootstrap; dedicated dispatch integration passes with platform shims. Frontend is not published and production savings are unmeasured; the backend idle gate is live. Exclude concurrent glass edits. No homework storage, UI copy, push cadence or exam-list polling changes.
