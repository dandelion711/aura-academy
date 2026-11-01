---
title: Glisse 0.5 paired traces show mobile runtime and fallback frame regressions
author: Yaroslav
date: 2026-11-01
branch: main
touches:
  - scripts/compare-glisse-performance.mjs
  - scripts/trace-glisse-update-performance.mjs
  - docs/performance-audit/glisse-update-2026-11-01.md
  - docs/performance-audit/glisse-update-2026-11-01.json
---

## Decided
Compare exact commits 6dbcbdf (0.4.3) and 5aaad88 (0.5.0), not older pre-Glisse history. Archive separate production source trees with separate Glisse copies and Nitro caches; build sequentially and serve ports 4171/4172. Other dependency versions stay identical. Explicit English, identical dismissed install invitation, intercepted synthetic data, fresh contexts and bypassed service workers make comparisons controlled. Alternate version order over three repeats. Save Chrome traces and network logs as well as scores. The new trace harness separately measures normal worker mode and upstream fallback with Worker support removed. Lighthouse and interaction workloads run sequentially.

## Tried and ruled out
Lighthouse 12.6.1 exposes raw artifacts as artifacts.Trace and artifacts.DevtoolsLog, not artifacts.traces.defaultPass. The Homework card navigates to view=assignments. Cancel the outstanding rAF callback between measurement segments to prevent duplicate sampling loops. Do not infer smoother motion from lower JavaScript totals: fallback menu JS decreased while p95 frame intervals worsened. Aggregate desktop CPU/raster/GPU work decreased too, so these totals do not establish the precise stall cause.

## Watch out
36 cold-load audits and 24 interaction traces are summarized in docs/performance-audit/glisse-update-2026-11-01.md/json. Mobile performance-page score median 52→48, TBT 373→501ms; individual TBT ranges do not overlap in this sample, but three repeats are not statistical certainty. Normal menu p95 frame intervals stay around 16.7–16.8ms. Fallback menu p95 worsens 66.6→116.7ms mobile and 16.8→50.1ms desktop. Worker binary is identical; emitted JS adds 13,401 raw / 4,153 gzip bytes. Local responses are uncompressed; CPU slowdown is not phone GPU simulation; rAF intervals are not actual GPU frame presentation or field INP. No application behavior is changed by this audit. Raw artifacts stay local outside git and exclude environment files. Existing exam edits from another task must not enter this commit. Trail prose keyword matches document observations and preserve the worker; they do not reverse earlier motion or authentication decisions.
