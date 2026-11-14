---
title: Glisse 0.6 upgrade uses matched Aura builds and shows mixed load results
author: Yaroslav
date: 2026-11-14
branch: main
touches:
  - package-lock.json
  - package.json
  - docs/performance-audit/glisse-0.6-2026-11-14.json
  - docs/performance-audit/glisse-0.6-2026-11-14.md
---

## Decided
Pin Glisse 0.6.0; public declarations match 0.5.0 and Aura needs no component migration. Compare the same Aura b920130 source with only Glisse changed, sequential standalone production builds, 36 load audits and 24 interaction traces. Results and all measurement rows are in docs/performance-audit/glisse-0.6-2026-11-14.md/json.
## Tried and ruled out
Do not infer a general speedup from mobile Performance's score increase: overview's median score decreases and TBT ranges overlap widely. Menu/widget frame p95 remains around 16.7–16.8ms; script CPU is close or slightly higher. Context7 did not index Glisse, and upstream has no latest GitHub release or root changelog; npm registry confirms latest 0.6.0.
## Watch out
Emitted requested JS increases 17,370 raw bytes. These local Chrome measurements use synthetic data and uncompressed Node responses, not deployed CDN, physical phones or Safari. Keep existing cached worker-failure recovery. Raw traces live outside git under /tmp/aura-glisse-060-loads and /tmp/aura-glisse-060-traces.
