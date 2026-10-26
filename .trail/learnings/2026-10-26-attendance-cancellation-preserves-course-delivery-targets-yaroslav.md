---
title: Attendance cancellation preserves course delivery targets
author: Yaroslav
date: 2026-10-26
branch: main
touches:
  - ".github/workflows/lighthouse.yml"
  - docs/lighthouse-ci.md
  - lighthouserc.cjs
  - package.json
  - scripts/lighthouse/auth.cjs
  - scripts/lighthouse/browser.integration.mjs
  - scripts/lighthouse/config.test.mjs
  - scripts/lighthouse/run.mjs
  - scripts/lighthouse/summary.mjs
  - scripts/lighthouse/summary.test.mjs
---

## Decided
Attendance cancellations send session.cancel_replace. The backend also treats session.cancel as automatic cancellation with one replacement, protecting existing clients. Cancellation and replacement commit together and reject if no eligible slot exists. Assigned teachers retain cancellation rights, restricted to their own lessons. Cancelled exceptions no longer count toward session or minute targets. Replacement duration matches the cancelled lesson, including a partial final lesson. Legacy preview_lesson_change/save_lesson_change delegate cancellation to the existing conflict-aware makeup transaction and include revision-sensitive preview tokens. English and Russian copy describes replacement scheduling.

## Tried and ruled out
Counting cancelledWithoutReplacement toward the course target left live courses short. A plain renewal of the affected live course would have restored an overlapping occurrence, so the repair used reviewed explicit replacements at eligible future slots instead. Production course bf95f51b-0e83-4f17-8f5e-66b8436df3b7 was repaired from 34 to its 36-lesson target, without moving active lessons. The branch-wide trail check reports pre-existing Lighthouse workflow and documentation keyword matches; this change does not edit those files or reverse those learnings.

## Watch out
Backend migration and both course-platform and course-maintenance functions were deployed. Frontend edits remain local until the user deploys them. Tests cover exact session/minute targets, repeated and historical cancellations, retry safety, assigned teacher permissions, unavailable replacement rejection, legacy SQL transactions and intercepted desktop/mobile teacher attendance flows for dated and open-ended cohorts. Do not claim real production browser interaction from intercepted tests. Existing domain Command.data uses any and triggers the pre-existing no-explicit-any lint rule. Retain unrelated working-tree edits when committing these changes.
