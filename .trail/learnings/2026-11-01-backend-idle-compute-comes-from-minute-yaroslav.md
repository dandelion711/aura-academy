---
title: "Backend idle compute comes from minute jobs, not an observed runaway"
author: Yaroslav
date: 2026-11-01
branch: main
touches:
  - docs/performance-audit/backend-compute-2026-11-01.md
---

## Decided
The November 1 read-only audit found a permanent increase after October 30: exam-media cleanup invokes every minute even with no exam rows. Push also polls every minute and its inspected delivery summaries were all empty. In the fixed October 31 07:40 to November 1 07:40 UTC window the two jobs generated 2876 of 2924 function requests and 196.422 of 201.015 recorded CPU seconds. See the dated report for evidence and limits. No runtime behavior was changed.
## Tried and ruled out
Do not call elapsed gateway time CPU, old cumulative pg_stat_statements totals a recent spike, or idle invocation reductions verified dollar savings. SQL cron success only confirms HTTP dispatch, so check function responses too. Cloudflare auth was expired; Yandex CLI and LiveKit billing metrics were not available.
## Watch out
Preserve the exam one-minute removal/reconciliation guarantee when gating idle media calls. The exam hook polls every five seconds without visibility or overlap protection; this is a scaling risk, not an observed incident. Current counters and no exam rows do not prove no previous host or LiveKit usage. Do not run mutation-based benchmark fixtures against production.
