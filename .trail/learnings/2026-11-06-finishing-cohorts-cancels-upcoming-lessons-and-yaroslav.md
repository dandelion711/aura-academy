---
title: Finishing cohorts cancels upcoming lessons and requires confirmation for started lessons
author: Yaroslav
date: 2026-11-06
branch: main
touches:
  - scripts/test-database.mjs
  - scripts/test-finished-cohorts-database.mjs
  - scripts/test-teacher-cohorts-edge.mjs
  - src/components/portal/CoursePlatform.tsx
  - src/i18n/portal/en.ts
  - src/i18n/portal/ru.ts
  - src/i18n/portal/zh.ts
  - src/lib/course-platform/domain.ts
  - src/lib/course-platform/finished-cohorts.test.ts
  - src/lib/course-platform/finished-deprecation.ts
---

## Decided
Finishing now rejects planned lessons with startsAt earlier than now, matching the admin Awaiting confirmation label (including ongoing lessons). Planned lessons at or after now are permanently cancelled without replacement, student charge, or teacher pay before recoverable deprecation. Unused cancelled slots leave active storage; delivered lessons and protected learning/financial evidence remain. Update the domain helper, final-state invariant, managed commit wrapper, legacy cleanup, and deferred class check together. English, Russian, and Chinese finish help and errors describe this behavior.

## Tried and ruled out
The former future/end-time guard blocked normal finishing while silently allowing unused unconfirmed past lessons to be deprecated. Do not retain that rule. Do not block unrelated saves for already-finished cohorts carrying protected planned past history from the previous implementation; explicit finishing still requires those lessons to be resolved. A same-batch session.outcome may resolve an old persisted planned lesson before finishing, even if the cancelled slot is then deprecated.

## Watch out
The isolated database runner needs a cron.schedule shim because live-exam migrations register background jobs outside the Platform integration split. The shim does not verify cron execution. Cancellation fixtures must reconcile before closing a financial period, and future homework-protection fixtures need enrollment covering the future lesson. Test domain preview/apply/retry and no mutation on rejection, the Edge preview/apply boundary, and both managed and legacy SQL commits. The migration and backend/frontend changes need deployment before this changes live cohorts.
