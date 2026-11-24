---
title: Attendance disabled state must not be inferred from an empty current enrollment list
author: Yaroslav
date: 2026-11-06
branch: codex/release-upcoming-lessons
touches:
  - scripts/test-portal-history-browser.mjs
  - src/components/portal/StudentPortal.tsx
  - src/lib/student-overview.test.ts
  - src/lib/student-overview.ts
---

## Decided
Attendance configuration on the student overview uses authorized active cohorts with Current or Upcoming enrollment. Results still use current-enrollment data. studentAttendanceEnabled returns null when no eligible cohort exists, true if any eligible cohort enables attendance, false only if eligible cohorts all disable it. Reuse studentScheduledClasses with next-lesson selection.

## Tried and ruled out
An empty current-enrollment class list made Array.some return false and displayed a disabled-setting claim for a future enrollment with attendance enabled. Do not broaden attendance score records to future enrollment, change database settings, or infer disabled from no rows. Previous next-lesson fix did not cover this separate attendance message.

## Watch out
Regression tests cover upcoming enabled, explicitly disabled, unrelated student and finished cohort. Upcoming-enrollment browser mode now asserts No attendance yet and absence of the disabled message on desktop/mobile. Trail check matches around membership and overview summaries are intentional: configuration discovery changes, score and wallet scopes do not.
