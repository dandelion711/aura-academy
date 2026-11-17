---
title: Daily lesson analytics differs from committed monthly billing
author: Yaroslav
date: 2026-11-03
branch: main
touches:
  - docs/exam-ui-screenshots/01-teacher-schedule.png
  - docs/exam-ui-screenshots/02-teacher-exam-list.png
  - docs/exam-ui-screenshots/03-teacher-exam-details.png
  - docs/exam-ui-screenshots/04-teacher-monitoring-and-log.png
  - docs/exam-ui-screenshots/05-teacher-errors-only.png
  - docs/exam-ui-screenshots/06-student-overview.png
  - docs/exam-ui-screenshots/07-student-camera-setup.png
  - docs/exam-ui-screenshots/08-student-positioning.png
  - docs/exam-ui-screenshots/09-student-exam-notices.png
  - docs/exam-ui-screenshots/10-student-ready.png
---

## Decided
The owner clarified that Analytics should show student charges and teacher earnings per lesson date, with daily totals: two RUB 1500 lesson charges should total RUB 3000 on that day. Read-only production investigation confirmed that the current November billed total includes prepaid planned future lesson obligations because reconcile marks funded obligations committed. At inspection, delivered November charges were RUB 1500 dated November 1 and RUP 390 dated November 2. No ledger or analytics behavior was changed during this explanation.

## Tried and ruled out
Do not equate committed with delivered or a wallet allocation with cash received on the lesson date. The overview chart currently uses receipts and recorded teacher payouts; changing only its heading would not implement lesson-day billing or earned payroll. Do not classify pending planned lessons as confirmed delivery without an explicit recognition policy.

## Watch out
Asked the owner whether daily reporting should recognize only confirmed delivered lessons or all elapsed scheduled lessons, including those awaiting confirmation. Keep charge amounts separate from funding and actual cash receipt dates. The current live records use lesson-based tuition; packages, monthly purchases and replacements require explicit allocation rules rather than repeating a whole purchase on every linked lesson. Any later implementation must preserve the complete-ledger wallet allocation and original financial records. Actual screen checks remain with the owner.
