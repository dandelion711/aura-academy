---
title: Investigate zero prepaid balances through ledger allocation and attendance
author: Yaroslav
date: 2026-11-08
branch: main
touches:
  - src/lib/course-platform/domain.ts
  - src/lib/course-platform/student-balances.ts
---

## Decided
For a reported payment with zero current balance, locate the student profile, then inspect private.course_platform_records events, active obligations, tuition terms, and linked sessions. Run the existing balances function against the scoped live records to verify received, sharedAccountFunds, dueNow, paidThrough, and allocation dates. Settled receipts pay the oldest active charges first, regardless of the receipt date; current balance includes funded undelivered lessons and leftover credit, not historical receipts already consumed by delivered lessons.

## Tried and ruled out
An empty public.payments result does not prove a missing payment: course receipts live in private.course_platform_records as events with student IDs inside legs, while course_id and student_id may be null. Original audit currency may differ from current event currency after an explicitly audited maintenance.currency_relabel; check that audit before diagnosing currency loss.

## Watch out
Absent attendance can retain charge:true, whereas excused attendance with charge:false deactivates that student charge. Report these exact flags without assuming either charge is wrong. Do not alter financial records during an investigation or store individual student records in a team learning.
