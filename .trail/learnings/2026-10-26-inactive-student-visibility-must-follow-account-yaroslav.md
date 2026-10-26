---
title: Inactive student visibility must follow account status through cohort management
author: Yaroslav
date: 2026-10-26
branch: main
touches:
  - scripts/test-cohort-admin.mjs
  - scripts/test-teacher-cohorts-browser.mjs
  - scripts/test-teacher-cohorts-edge.mjs
  - src/components/portal/CohortSetup.tsx
  - src/components/portal/CohortWorkspace.tsx
  - src/components/portal/CoursePlatform.tsx
  - src/components/portal/RecordPaymentDialog.tsx
  - src/components/portal/StaffPortal.tsx
  - src/components/portal/TeacherCohorts.tsx
  - src/components/portal/cohort-admin/AdminCohortWorkspace.tsx
---

## Decided
Extend the default-off inactive student filter beyond the main directory to admin all-cohort and individual rosters, student balances, tuition overrides, teacher cohort rosters, legacy class people lists, payment pickers, and enrollment/action pickers. Account status is distinct from dated enrollment participation. Preserve canonical snapshots, receipts, and precomputed balances; only derive filtered display rows and matching counts. All-cohort student lists also offer the existing inactive-cohort switch. New enrollment/setup choices exclude explicitly inactive accounts.

The course-platform load response now selects and returns profile status for the same authorized people it already returned. Merge current snapshot fields into fallback staff profiles without losing email. The shared isInactiveStudent predicate leaves absent status visible for old snapshots/demo compatibility; the deployed backend supplies real status. Opening payment directly for a deliberately selected inactive row reveals that selection; hiding inactive choices clears an inactive selection. Enrollment pickers also clear hidden choices.

## Tried and ruled out
Filtering StudentsView alone misses the separate enrollment-backed cohort management tables. Do not globally remove inactive people/enrollments from the canonical snapshot, recompute wallets from filtered rows, change account/course status on a visibility toggle, or widen teacher authorization. Do not equate an enrollment pause with an inactive account. Prior learning that limited filters to directories was an incomplete scope for the user's request; historical roster/balance rows now have reversible visibility filtering too, while receipt history remains intact.

## Watch out
Admin/teacher intercepted browser checks exercise the actual screens, including all-student and cohort roster recovery, balances, payment choices, teacher inactive roster recovery, counts, and mobile layout. The eight real-handler adapter tests pass, with select projections enforced so missing status columns fail; all 302 course tests, typecheck and touched-source lint pass. Course-platform backend version 31 is active with JWT verification retained; all deployed dependency files matched the existing bundle, with only the load projection changed. A read-only live query confirmed active/paused student statuses exist.

Trail check's matches on search/course/status/student/account/payment vocabulary were reviewed: fixtures use unique archived names; filters are display-only and retain drafts, access scopes, and authoritative financial records. No receipt defaults, wallet arithmetic, impersonation, or authorization rules change.
