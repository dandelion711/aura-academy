---
title: Retry only the specific temporary profile JWT rejection
author: Yaroslav
date: 2026-11-14
branch: main
touches:
  - scripts/test-auth-browser.mjs
  - src/context/AuthProvider.tsx
  - src/lib/auth-errors.ts
  - src/lib/auth-session.test.ts
  - docs/exam-ui-screenshots/01-teacher-schedule.png
  - docs/exam-ui-screenshots/02-teacher-exam-list.png
  - docs/exam-ui-screenshots/03-teacher-exam-details.png
  - docs/exam-ui-screenshots/04-teacher-monitoring-and-log.png
  - docs/exam-ui-screenshots/05-teacher-errors-only.png
  - docs/exam-ui-screenshots/06-student-overview.png
---

## Decided
Profile reads now classify HTTP 401 with PGRST303 and the exact message JWT issued at future as recoverable. The existing auth-session owner retries once with the current token, exposes manual retry after repeated failure, and preserves same-account state on temporary background failures. Invalid/expired JWTs and missing or inactive profiles remain nonretryable. This hardens a known failure mode without claiming that production's exact JWT rejection reason has been confirmed.

## Tried and ruled out
Do not classify all 401 responses or all PGRST303 messages as recoverable; expired JWTs use the same code. No fresh token is minted for this retry. Existing 300ms retry and recovery controls are reused rather than introducing a second retry owner. Trail check's lexical matches to earlier JWT investigation notes do not invalidate handling this documented error condition; it remains explicitly a conditional mitigation.

## Watch out
24 auth unit tests and production build pass. Repository typecheck still fails on unrelated ExamMedia maxBitrate and StudentExamSetup unused VideoOff errors. Synthetic browser coverage was extended but the existing baseline failed before the new cases (navigation timeout on port 8080 and disabled sign-in on a fresh dev server); do not claim browser recovery verified. Production deployment is separate: the live release lineage differs from local main, as documented in the November 6 deployment learning. No infrastructure upgrade or deployment performed.
