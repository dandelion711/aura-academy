---
title: Cancellation replacement allows courses without teacher rates
author: Yaroslav
date: 2026-11-01
branch: main
touches:
  - src/lib/course-platform/domain.test.ts
  - src/lib/course-platform/domain.ts
---

## Decided
Replacement scheduling permits a teacher without a rate on the original lesson date to remain without one on the replacement date. When a rate covered the original date, replacement still requires rate coverage. This preserves existing pay coverage while allowing unpriced courses to cancel.

## Tried and ruled out
Requiring a rate for every replacement date blocks every candidate for active courses that intentionally have no rate configured; four active production courses had no course-platform rates on 2026-11-01. Do not remove the existing expired-rate and learner enrollment protections.

## Watch out
The course-platform domain runs both in the client and in the course-platform and course-maintenance edge functions. Shipping the fix requires updating the relevant deployed functions and frontend separately. The legacy SQL cancellation path uses its own assignment rules. Regression tests cover missing rates, credit transfer, retries, and expired rates, not a live cancellation.
