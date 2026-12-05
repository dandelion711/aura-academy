---
title: "Backend idle compute comes from minute jobs, not an observed runaway"
author: Yaroslav
date: 2026-11-01
branch: main
touches:
  - docs/performance-audit/backend-compute-2026-11-01.md
---

## Decided
The November 1 read-only audit found idle minute-level background polling: push polls every minute and its inspected delivery summaries were all empty. See the dated report for evidence and limits. No runtime behavior was changed.
## Tried and ruled out
Do not call elapsed gateway time CPU, old cumulative pg_stat_statements totals a recent spike, or idle invocation reductions verified dollar savings. SQL cron success only confirms HTTP dispatch, so check function responses too. Cloudflare auth was expired; Yandex CLI was not available.
## Watch out
Do not run mutation-based benchmark fixtures against production.
