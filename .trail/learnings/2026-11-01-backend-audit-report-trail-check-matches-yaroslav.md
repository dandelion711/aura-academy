---
title: Backend audit report trail check matches are lexical
author: Yaroslav
date: 2026-11-01
branch: main
touches:
  - docs/performance-audit/backend-compute-2026-11-01.md
---

## Decided
The November 1 backend report is observational documentation only. Branch-wide trail check included earlier exam docs; the HEAD-scoped check also flagged lexical overlaps in the new report. The report explicitly distinguishes elapsed time from CPU, historical counters from recent spikes, and theoretical savings from bills, and performs no auth, media, UI or schema changes. These matches do not describe behavioral conflicts, so retain the evidence and explain the override in the documentation commit.
## Tried and ruled out
Do not remove measurement caveats or distort evidence just to avoid lexical matches against earlier learnings. No existing learning was edited.
## Watch out
Both check scopes exit 1 with lexical matches. Record this accurately rather than claiming trail check passed.
