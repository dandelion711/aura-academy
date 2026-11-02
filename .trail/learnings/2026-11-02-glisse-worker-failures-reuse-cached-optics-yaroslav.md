---
title: Glisse worker failures reuse cached optics through an idle local raster queue
author: Yaroslav
date: 2026-11-02
branch: main
touches:
  - src/components/ui/glass-panel.tsx
  - src/lib/glass-panel-maps.ts
  - scripts/test-mobile-portal-startup.mjs
  - scripts/compare-glisse-performance.mjs
  - scripts/trace-glisse-update-performance.mjs
  - docs/performance-audit/glisse-recovery-2026-11-02.md
  - docs/performance-audit/glisse-recovery-2026-11-02.json
---

## Decided
Retain Glisse 0.5 and real menus. When Workers are absent or fail, reuse the existing cached 0.4.3 optics through a lazy module and serial idle-time raster queue, with async FileReader encoding on the main thread. Keep upstream Glass for missing OffscreenCanvas, encoding errors and existing marked-backdrop restrictions. This supersedes the earlier immediate upstream-Glass fallback after Worker failure; optical density and pixel math stay unchanged. Normal Worker operation remains off-thread.

## Tried and ruled out
Generic React memoization does not address Glisse's internal per-render refit effects, especially with recreated props. Do not claim full original performance from the fallback improvement. Three paired mobile runs versus 6dbcbdf show fallback menu JS 1594→184ms and frame p95 66.6→16.8ms, while normal menu JS 170→269ms and mobile performance-page score 50→47 / TBT 381→538ms remain worse. The historical November 1 values are a different-day comparison, not a third experimental arm.

## Watch out
Production startup checks cover worker-error, no-worker and no-canvas lens initialization and navigation; menu matrices and 54 pixel cases pass. Typecheck retains two existing exam errors. Local rAF/CPU-throttled benchmarks do not establish actual phone GPU or WebKit performance. Benchmark filters allow focused page/device cases; trace tests must assert missing Worker independently of whether the optimized cached renderer successfully initializes. Other concurrent API/notification/backend edits must not enter this commit. See docs/performance-audit/glisse-recovery-2026-11-02.md/json for scoped results and limitations.
