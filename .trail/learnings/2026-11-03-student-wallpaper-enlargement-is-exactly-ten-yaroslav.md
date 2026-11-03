---
title: Student wallpaper enlargement is exactly ten percent
author: Yaroslav
date: 2026-11-03
branch: main
touches:
  - src/styles.css
  - scripts/test-wallpaper-pwa-browser.mjs
  - docs/student-wallpaper-quality-2026-11-03.md
---

## Decided
The user requested 10% wallpaper enlargement and a push after the higher-quality AVIF update. Supersede the earlier instruction to preserve -20vmax overscan: use inset: -5% on the fixed student pseudo-element. Top/bottom percentages use the viewport height and left/right use its width, making the cover rectangle 110% on both axes, so source-image scaling is exactly 10% above normal cover regardless of aspect ratio. Keep quality-90 10-bit assets, the 1024px artwork breakpoint, snapshot wallpaper copying and production cache behavior.

## Tried and ruled out
Using -10vmax or -5vmax would still produce an aspect-ratio-dependent zoom rather than the requested 10%. A transform on the wallpaper would need separate handling in copied widget planes; percentage insets are already captured as computed pixel bounds by existing transitions.

## Watch out
Production wallpaper browser checks verify all seven viewport/DPR cases show 10%, then verify both image hashes and decoding offline after a full browser restart with HTTP caching disabled and the origin stopped. Do not infer physical installed-PWA or Safari behavior from Chrome checks. Earlier local main also contains unrelated unpushed work; clarify push scope before publishing all of it. Historical branch-wide trail-check keyword matches in bun.lock and analytics documentation are unrelated to this CSS/test/docs change.
