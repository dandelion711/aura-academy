---
title: Admin student balances reuse shared prepaid wallet totals
author: Yaroslav
date: 2026-10-26
branch: main
touches:
  - src/components/portal/StaffPortal.tsx
  - src/components/portal/cohort-admin/AdminCohortWorkspace.tsx
  - src/lib/course-platform/student-balances.ts
  - src/lib/course-platform/student-balances.test.ts
  - src/i18n/portal/teacher-cohorts.ts
  - scripts/test-cohort-admin.mjs
---

## Decided
Show Current balance in the admin student directory, cohort student roster, and billing table. Reuse authoritative AccountSummary.sharedAccountFunds with accountFunds fallback. The teacher cohort roster already displays the authorized currentBalance summary for managed and currently taught cohorts; its existing flow and permissions remain valid. studentBalanceTotals counts each student's shared wallet once per currency; if a shared total is absent, sum that student's cohort accountFunds. Preserve zero balances, separate currencies, currency-specific precision, and unavailable/no-activity states. Reuse existing English/Russian labels and add a localized explanation of prepaid tuition.

## Tried and ruled out
Do not use sharedCredit as the current balance: it excludes funds already allocated to future tuition. Do not add repeated sharedAccountFunds across cohort rows or mix currencies or students. No backend or teacher access changes are needed. Reviewed trail check's matches on the touched files: student/amount/currency and table-row keywords are false positives; this display change neither changes payment defaults nor service-role access checks. The branch also contains unrelated existing check flags.

## Watch out
The student directory uses the parent staff snapshot; teacher summaries come from the authorized server projection. Admin and teacher intercepted browser flows pass, including phone layouts, and all 292 course tests pass. The browser fixture deliberately sets prepaid balance to 12500 with credit zero, so replacing balance with credit fails. Other work in the shared checkout can affect a full typecheck; inspect its latest result separately.
