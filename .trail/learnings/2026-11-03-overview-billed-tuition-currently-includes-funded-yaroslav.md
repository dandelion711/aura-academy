---
title: Overview billed tuition currently includes funded future lesson charges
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
The owner expects billed tuition to mean student charges attributable to lessons on the selected day (for example two charges of RUB 1500 total RUB 3000), and questioned the near-USD-300 November total on November 3. Read-only production investigation confirmed future November obligations are included. Explain the current definitions and mismatch before changing financial behavior; this request asks for an explanation of each Overview metric.

## Tried and ruled out
Do not explain the discrepancy as monthly subscriptions without checking actual records. The observed November charges all used lesson-based tuition. Analytics selects active, committed, non-retired obligations by obligation date over the entire selected month. Domain reconcile can commit future obligations when wallet funding is allocated, so committed does not mean delivered. November 1–3 dated charges are different from verified delivered-lesson revenue and should not be labeled as that without checking sessions.

## Watch out
The Overview chart plots receipts and recorded teacher payments, not tuition billed. Student unfunded and teacher unpaid are present-day settlement of period charges/earnings, not historical month-end balances. Teaching hours are lesson duration, not summed co-teacher hours; attending counts unique present/late students. The owner wants clearer actual daily charges versus future planned/funded amounts. No metrics or production financial records were changed during this explanation.
