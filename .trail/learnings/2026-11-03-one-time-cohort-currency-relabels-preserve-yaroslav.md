---
title: One-time cohort currency relabels preserve every numeric financial field
author: Yaroslav
date: 2026-11-03
branch: main
touches:
  - scripts/data-fixes/three-cohort-rup-currency.sql
  - docs/exam-ui-screenshots/01-teacher-schedule.png
  - docs/exam-ui-screenshots/02-teacher-exam-list.png
  - docs/exam-ui-screenshots/03-teacher-exam-details.png
  - docs/exam-ui-screenshots/04-teacher-monitoring-and-log.png
  - docs/exam-ui-screenshots/05-teacher-errors-only.png
  - docs/exam-ui-screenshots/06-student-overview.png
  - docs/exam-ui-screenshots/07-student-camera-setup.png
  - docs/exam-ui-screenshots/08-student-positioning.png
  - docs/exam-ui-screenshots/09-student-exam-notices.png
---

## Decided
For the user's explicit historical currency-label correction on 3 November 2026, use an isolated, revision-locked SQL data fix rather than add a cohort-management action. RUP already has two-decimal support. Three named managed cohorts contained nine students, 26 terms, 310 obligations and 15 receipts in RUB; all were relabeled to RUP without changing amounts. Nine unused zero-price legacy billing defaults also changed from USD to RUP. Live revision advanced 388 to 389 and a dedicated maintenance audit retains old currencies and record identities. Preserve original audit command payloads as history.

## Tried and ruled out
Normal tuition edits and the legacy future-only currency-change RPC cannot relabel settled receipt history. A broad migration UI is unnecessary for this isolated request. Do not update arbitrary same-student records in other cohorts, rewrite only one allocation in a shared receipt, convert amounts or recalculate historical discounted prices. The SQL rejects other-cohort membership, shared receipts, legacy money, deprecated batches, drafts and unexpected counts. No teacher earnings/rates existed; zero-value calendar teacher projections are outside this student billing correction.

## Watch out
The exact SQL passed a copy-of-live-data rehearsal, idempotency, and rollback checks for stale revisions, shared receipts, wrong counts and nonempty defaults. Independent fresh live snapshot comparison proved all other fields unchanged. Full-state before/after balances and coverage matched numerically; payment defaults for all nine students resolve to RUP with unchanged amounts. Fourteen existing currency/payment tests passed. JSON row aggregates without ORDER BY can reorder updated rows; compare relational snapshots by stable keys. Local PGlite inherits the machine timezone; set UTC when comparing JSON timestamptz representations. Browser screens were not inspected. Trail check's vocabulary matches do not override this explicit one-time correction authorization: no shared-wallet double counting, partial receipt rewriting, default algorithm changes, deletion, status changes, or UI/build changes occur. The production SQL asserts revision 388 before first execution; its audit marker makes later repetitions no-ops.
