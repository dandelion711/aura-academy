---
title: Cohort cleanup review must include JSON links and shared data boundaries
author: Yaroslav
date: 2026-11-01
branch: main
touches:
  - scripts/compare-glisse-performance.mjs
  - docs/cohort-data-cleanup-review-2026-11-01.md
  - scripts/trace-glisse-update-performance.mjs
---

## Decided
Inventory cohort ownership through live foreign keys plus engine JSON links, audit commands, financial-event legs, notification targets/event keys, report snapshots, drafts and attached-file references. Distinguish stored tables from computed views and engine/SQL mirrors. The read-only review is in docs/cohort-data-cleanup-review-2026-11-01.md: 42 stored SQL relation types, four computed views, 13 engine collections, indirect queues/notifications and shared-record boundaries. Counts are a point-in-time example, not cleanup authorization.

## Tried and ruled out
Do not scope cleanup to tables named cohort or class, count projections as unique data, interpret an empty register view as source deletion, or remove global wallets/profiles/resources because one cohort ended. The example cohort has 46 terminal legacy outbox records (41 superseded, five delivered), 52 linked audit entries, 35 calendar revisions and three inactive but committed obligations. Inactive obligations are candidates for review, not automatically disposable. Its published report and unrevoked certificate depend on preserved history.

## Watch out
The deployed lesson-calendar revision child table lacks the deprecated-row capture trigger installed on older lesson children. If recoverable lesson cleanup is broadened, explicitly preserve/rebuild this metadata instead of assuming future foreign-key descendants were automatically included. The SQL attendance register has zero rows for the example while source attendance has 35 because the view requires current enrollment. Live storage objects and selected file references are empty; external-provider and browser-local inventories were not independently verified. User requested review only: no cleanup or application changes are authorized by this inventory.
