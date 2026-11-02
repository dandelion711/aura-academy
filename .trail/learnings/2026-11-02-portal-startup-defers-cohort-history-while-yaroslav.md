---
title: Portal startup defers cohort history while retaining authorized on-demand reads
author: Yaroslav
date: 2026-11-02
branch: main
touches:
  - scripts/test-teacher-cohorts-edge.mjs
  - src/components/exams/ExamWorkspace.tsx
  - src/components/portal/CoursePlatform.tsx
  - src/components/portal/StaffPortal.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/portal/StudentView.tsx
  - src/components/portal/TeacherCohorts.tsx
  - src/context/NotificationProvider.tsx
  - src/lib/certificates/api.ts
  - src/lib/course-platform/api.ts
---

## Decided
The owner now wants data from finished and archived cohorts omitted from immediate student, teacher and admin portal loading, while retaining the same authorized access on demand. Implement separate current/history read scopes after filterCourseState. Keep small cohort/membership/teacher headers for discovery and mark deferredCourseIds. Never move or delete canonical ledger/learning records merely to shrink startup. Compute wallet totals and teacher billing from the full state before filtering response rows. Cache keys include account token, scope and selected cohort IDs.

Student Performance uses the selected cohort, so opening current scores does not prefetch other old cohorts. SQL invoker RPCs provide compact legacy report/certificate headers and scoped assessments through the existing evaluation gates. Attendance/homework/billing/announcements and staff workspaces load historical detail when explicitly opened. Staff student previews keep staff credentials and existing projection. Overview exam lists exclude closed sessions and logs; full exam history remains in its workspace. The bell loads unread actionable metadata; the full inbox remains available.

## Tried and ruled out
Display-only filtering still transfers archived payloads and is insufficient for this request. Do not compute balances from the slim state, drop directory/access references, change profile/enrollment/course statuses, partially rewrite multi-cohort receipts, or treat lack of loaded scores as zero. Existing teacher/student authorizers remain in force, including historical enrollment and evaluation locks. New SQL wrappers are security invoker and authenticated-only; full existing APIs remain compatible. Review trail check's lexical matches as intentional scoped read changes, not modifications to canonical snapshots, wallet formulas, permissions, inactive-student visibility or staff-preview camera rules.

## Watch out
349 course/certificate/performance/preview tests, ten real-handler tests, focused SQL RLS/scope checks and intercepted browser screens pass. Browser coverage includes student desktop/390px, teacher/admin startup and history lists, student single-cohort scores/report/certificate, retry after 503 and direct-link reload. It is not every screen or physical-device certification. The Yandex production build passes. Full TypeScript still reports pre-existing ExamMedia maxBitrate and StudentExamSetup unused VideoOff errors. Backend version 37 with JWT verification and migration 20261102034746 are deployed; live actual-member reads confirm zero finished homework at startup versus 35 on demand, with student directory/assessment and all 35 lessons retained. Cloudflare frontend publishing uses existing OAuth; Yandex CLI/Docker are absent locally.
