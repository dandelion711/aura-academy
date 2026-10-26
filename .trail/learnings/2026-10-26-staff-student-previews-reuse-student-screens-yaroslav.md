---
title: Staff student previews reuse student screens without impersonation
author: Yaroslav
date: 2026-10-26
branch: main
touches:
  - ".github/workflows/lighthouse.yml"
  - lighthouserc.cjs
  - package.json
  - scripts/lighthouse/auth.cjs
  - scripts/lighthouse/browser.integration.mjs
  - scripts/lighthouse/config.test.mjs
  - scripts/lighthouse/run.mjs
  - scripts/lighthouse/summary.mjs
  - scripts/lighthouse/summary.test.mjs
  - scripts/test-cohort-admin.mjs
---

## Decided
Teachers now have a My students workflow scoped to the cohorts in their authorized course snapshot; admins retain Students account management. Each roster row opens a read-only Student view. Shared StudentPortalContent and a display-only identity context reproduce student learning screens without replacing AuthProvider or the staff session. A local navigation context keeps tabs and published report details inside Students and preserves the roster search and cohort filter on return. The shared portal detail hook connects the shell's back control to the roster.

## Tried and ruled out
Do not impersonate a student, call student-only evaluation or calendar-management actions, or recompute student wallet balances from a filtered course state. Project the existing authorized snapshot with filterCourseState and retain its already computed balances for admins. Teachers retain only their existing billing summaries and receive an explicit full-history access explanation. Existing staff assessment reads are filtered to the selected student, and evaluation locks remain visible with submission disabled. The branch-wide trail check reports keyword matches in synthetic regression tests and other concurrent working-tree changes; these previews do not change financial allocations, login locale persistence, or authentication restrictions.

## Watch out
Staff views must use the selected student's identity for greetings, current cohorts, attendance and performance, while requests keep staff authentication. Filter cohort-specific announcements, reports (including nested report subjects), exams and certificates to the selected student's authorized cohorts. Changing student identity must discard stale asynchronous responses. Local intercepted browser coverage checks both staff roles on desktop and phone, selected-student exam gates, published report details, roster filtering and return state, permissions, and absence of student-only mutations. Existing student and teacher workflow browser tests pass; 303 course/projection/localization tests, typecheck and targeted lint pass. No live database changes or deployment were needed or performed.
