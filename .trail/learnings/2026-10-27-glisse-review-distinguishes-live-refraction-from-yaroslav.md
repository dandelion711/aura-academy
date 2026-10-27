---
title: Glisse review distinguishes live refraction from copied backdrops
author: Yaroslav
date: 2026-10-27
branch: main
touches:
  - docs/glisse-ui-assessment-2026-10-27.md
  - docs/performance-audit/glisse-measurements-2026-10-27.json
---

## Decided
This was an assessment only; no UI replacement was implemented or approved. Reviewed Glisse 0.4.3 at 61c1f6c and Aura at 55f783e. The recommendation is selective glass on functional controls, opaque learning/admin content, and Aura-owned routing, Radix overlays, localization, and accessibility. The effective portal card rule is .learning-workspace .portal-card with backdrop-filter:none; the earlier generic 24px blur rule is overridden. Isolated bundles with React external measured Button 9121 bytes gzip and all eight exports 14306; basic SSR passed all eight. Full evidence and limits are in docs/glisse-ui-assessment-2026-10-27.md.

## Tried and ruled out
Context7 did not resolve Glisse itself, so use its upstream source and live documentation. Do not equate small download size, a desktop demo, or jsdom tests with low runtime cost or cross-browser certification. No same-workload FPS or battery comparison was performed. The recommendation to avoid a wholesale replacement is based on code-path costs, not measured speed ratios.

## Watch out
Glisse selects live SVG backdrop refraction by Chrome/Chromium UA regex. Safari/Firefox can deep-clone marked data-glisse-backdrop content for every glass surface and keep each copy aligned/restyled in an unconditional per-frame loop. Without a marked source they keep blur/rim instead. Lens maps and SVG defs have no eviction. CSS-only refraction overrides do not disable hook work. Default 14px white filled-button labels have insufficient contrast on the default blue/red fills. Style injection needs an SSR/CSP integration plan; Input hard-codes Clear. Glisse Menu lacks Aura's Radix portal/collision behavior. Do not remove existing locale bundle separation or assume iOS browser branding selects the Chromium path. Recheck these findings against the pinned version when implementation starts.
