---
title: Admin analytics research separates verified records from inferred engagement
author: Yaroslav
date: 2026-11-02
branch: main
touches:
  - docs/admin-analytics-research.md
---

## Decided
Research only: docs/admin-analytics-research.md proposes an admin analytics destination for trends, continuity, learning, teaching, finances and platform workflows, complementing existing cohort administration. No analytics page, endpoint, schema or tracking was implemented. Reuse authoritative balances and identity mapping; distinguish current versus historical populations and anonymous cohort evaluations from teacher-specific feedback.

## Tried and ruled out
Raw homework completed percentages are not verified student completion: generated lesson_homework rows default to completed and current registers omit review provenance. Audit command counts are not portal usage. Current portal snapshots are not all-time history. Shared wallets cannot be summed repeatedly across cohort accounts. Anonymous answers cannot be joined back to student receipts or assigned automatically to a single teacher.

## Watch out
Recoverably deprecated cohort evidence is in private cold storage outside normal snapshots and projections. Explicit history scope alone does not include it. Live exams and cascading diagnostics expire after roughly 30 days; longer analytics need approved retained summaries. Existing scoring components can be disabled. These are research findings and proposed guardrails, not a production completeness audit or approval of the final metric definitions.
