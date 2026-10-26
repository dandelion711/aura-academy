---
title: Attendance cancellation reverses balance consumption and teacher earnings
author: Yaroslav
date: 2026-10-26
branch: main
touches:
  - src/lib/course-platform/domain.test.ts
---

## Decided
Cancellation from Attendance already sets studentCharge and teacherPay to false in both session.cancel and session.cancel_replace. Reconciliation restores the student's unspent prepaid balance and sets the cancelled lesson's net teacher earning to zero, including approved or paid earnings via cancellationDeduction. The original student purchase carries to the future replacement, avoiding a second charge. Recorded receipts and actual teacher payouts remain intact; money already paid to a teacher requires an explicit recovery entry. The user's requirement is automatic negation of the cancelled lesson's balance consumption and earnings.

## Tried and ruled out
No production behavior change or redeployment was needed. Add a direct regression across both cancellation commands and planned, delivered and paid lessons: a fully funded 40000 wallet reduced to 30000 by one delivery returns to 40000 after cancellation, with zero debt and zero original teacher earnings. Trial refresh and request replay cannot repeat the refund or deduction. trail check keyword matches on student/shared balance and cancellation words are false positives: these tests use a complete synthetic course state with one student, preserve same-currency receipts, and verify a replacement is created; they do not impersonate students, aggregate duplicate wallets, or restore cancellation without replacement.

## Watch out
A read-only production audit on 2026-10-27 found zero positive net teacher earnings for cancelled lessons and zero active non-monthly purchases linked only to cancelled lessons. Some timetable-excluded cancelled records retain original boolean flags, but are financially inactive. Explicit admin cancellation-policy overrides and calendar-month subscription fees are separate from attendance lesson cancellation. New coverage verifies balance consumption and payroll calculations; it is not a production browser or bank-transfer test.
