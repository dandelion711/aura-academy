---
title: Student workspaces retain data and prepare Attendance before navigation
author: Yaroslav
date: 2026-11-06
branch: main
touches:
  - scripts/test-portal-history-browser.mjs
  - scripts/test-widget-navigation-browser.mjs
  - src/components/portal/StudentPortal.tsx
  - src/hooks/use-widget-navigation.ts
  - docs/exam-ui-screenshots/01-teacher-schedule.png
  - docs/exam-ui-screenshots/02-teacher-exam-list.png
  - docs/exam-ui-screenshots/03-teacher-exam-details.png
  - docs/exam-ui-screenshots/04-teacher-monitoring-and-log.png
  - docs/exam-ui-screenshots/05-teacher-errors-only.png
  - docs/exam-ui-screenshots/06-student-overview.png
---

## Decided
The user reported macOS PWA Attendance loading only after a click and Overview loading again on dismissal. Keep successful student read snapshots keyed by account/scope/cohort for the mounted portal session, and deduplicate pending/completed reads until saves, retries, account changes or notification/focus freshness invalidation. Refreshes retain visible successful data. After current Overview completes, prepare unrestricted history and StudentWorkflow code for Attendance. This explicitly supersedes the older zero-history/detail-on-overview rule for student preparation; staff startup and explicit performance cohort reads retain their scopes.

## Tried and ruled out
A scope marker alone loses readiness on every Overview/history round trip. Repeatedly fetching Overview prevents measuring its closing target while ready. Native popstate listeners, even capture listeners, ran after the router committed React and cleared widget origin. Capture history dismissal through the router's onBeforeNavigate lifecycle instead; preserve pointer/keyboard and reduced-motion handling for explicit Overview actions.

## Watch out
The background preparation uses the existing complete history endpoint, including associated assessments/certificates, after the lightweight first scene; it is extra transfer in exchange for a ready Attendance calendar. Failed preparation is swallowed until the destination is requested, where it can retry. Snapshots are in memory, not persisted across a full app reload. Chromium fixture checks cover student desktop/narrow repeated visits and delayed authoritative refresh; installed macOS PWA/account-specific verification is separate. Trail check lexical matches in test prose and historical documents are not behavioral regressions: saves/focus refresh, launcher handlers, native overview compositing, awaited workflow navigation, and scoped performance queries remain intact.
