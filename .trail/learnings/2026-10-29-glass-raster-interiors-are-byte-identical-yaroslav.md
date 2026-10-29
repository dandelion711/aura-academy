---
title: Glass raster interiors are byte-identical and distant panels prepare on approach
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-mobile-portal-startup.mjs
  - src/components/ui/glass-panel.tsx
  - src/lib/glass-panel-maps.ts
  - src/lib/startup-motion.ts
  - docs/performance-audit/glass-raster-2026-10-29.json
  - docs/performance-audit/glass-raster-2026-10-29.md
  - scripts/test-glass-map-pixels.mjs
  - scripts/test-glass-panel-scheduling.mjs
---

## Decided
Fast-fill the flat interior of Glisse panel maps; keep the upstream edge math and full density. A conservative max(radius, bezel, 4px) inset gives neutral displacement and a highlight that quantizes to zero. Raw-byte parity covers 54 combinations against installed Glisse. Initial mobile raster requests drop from five to three with a 150px IntersectionObserver margin; missing observer retains eager rendering.
## Tried and ruled out
A 300px preparation margin saved little at 390px; 150px prepares the approaching row while deferring the last row. Do not judge page speed from the raw-map benchmark: its 54% reduction excludes PNG encoding and GPU work.
## Watch out
Production servers must restart after rebuilding or their cached SSR references point to removed asset hashes. Scroll each deferred panel into view before expecting its lens to initialize or resize. Worker failure replaces a panel DOM node: fallback tests must re-query rather than keep its old handle. Branch-wide trail check flags historical assessment/report prose; this change preserves the glass design and density. Use --base HEAD to also check this patch independently.
