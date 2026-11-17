---
title: Admin analytics billing projection is a toggle separate from delivered billing
author: Yaroslav
date: 2026-11-14
branch: main
touches:
  - src/components/portal/analytics/AdminAnalytics.tsx
  - src/components/portal/analytics/analytics.css
  - src/lib/analytics/report.test.ts
  - src/lib/analytics/report.ts
  - docs/exam-ui-screenshots/01-teacher-schedule.png
  - docs/exam-ui-screenshots/02-teacher-exam-list.png
  - docs/exam-ui-screenshots/03-teacher-exam-details.png
  - docs/exam-ui-screenshots/04-teacher-monitoring-and-log.png
  - docs/exam-ui-screenshots/05-teacher-errors-only.png
  - docs/exam-ui-screenshots/06-student-overview.png
---

## Decided
Clicking Tuition billed toggles to Billing projection. Projection sums active non-retired lesson/hour obligations for planned (including elapsed awaiting confirmation) and delivered lessons in the selected period/cohort. Cancelled and non-chargeable lessons are excluded. Include uncommitted obligations and count replacement chains once, prioritizing delivered lessons. Delivered billing, earnings, chart and registers retain their previous rules. Include projection currencies in FX inputs and projection in summary CSV.
## Tried and ruled out
Do not replace delivered-only billing globally or require planned obligations to be committed. The default trail check flags 20 historical prose matches in unchanged docs; these do not affect this change, which preserves wallet allocation and access rules.
## Watch out
Monthly/package/course purchases remain separate from lesson/hour activity. Both frontend and admin-analytics backend must be deployed together for the new summary field. Tests pass; browser interaction was not checked. Typecheck has existing ExamMedia maxBitrate and StudentExamSetup VideoOff errors.
