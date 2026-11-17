---
title: Analytics recognizes only confirmed delivered lesson charges and earnings
author: Yaroslav
date: 2026-11-03
branch: main
touches:
  - docs/admin-analytics-implementation.md
  - src/components/portal/analytics/AdminAnalytics.tsx
  - src/components/portal/analytics/CashflowChart.tsx
  - src/lib/analytics/report.test.ts
  - src/lib/analytics/report.ts
  - docs/exam-ui-screenshots/01-teacher-schedule.png
  - docs/exam-ui-screenshots/02-teacher-exam-list.png
  - docs/exam-ui-screenshots/03-teacher-exam-details.png
  - docs/exam-ui-screenshots/04-teacher-monitoring-and-log.png
  - docs/exam-ui-screenshots/05-teacher-errors-only.png
---

## Decided
The owner explicitly chose confirmed delivered lessons only for daily/monthly student charges and teacher earnings. Analytics now requires delivered session status, attributes student lesson/hour obligations to the surviving lesson date, and excludes funded future or elapsed planned lessons. The chart uses daily billed/cost buckets. Add a searchable server-paginated Lesson activity register and full CSV export so totals can be traced to individual lessons and original currencies. Receipts and recorded teacher payouts remain separate from lesson activity.

## Tried and ruled out
Committed does not mean delivered; wallet prepayment can commit future obligations. Do not change domain reconciliation or canonical financial records to alter reporting. Replacement-linked obligations are counted once. Monthly/package/course purchases are disclosed separately in Insights rather than repeated on each lesson or assigned an invented allocation. A test with two RUB 1500 charges requires daily/monthly/lesson totals of RUB 3000.

## Watch out
Current payment coverage is not cash received on the lesson date. Teacher earnings can be in a different currency from student charges; lesson rows split by currency. Graph checks may lexically flag delivered/date/currency/replacement words; these changes preserve original wallet allocation, cancelled lessons remain excluded, and no historical FX or partial combined total is introduced. Under-the-hood tests/build and live read checks cover this change; screens remain with the owner.
