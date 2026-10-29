---
title: Widget expansion gets a bounded paint and material preparation window
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - src/components/ui/glass-panel.tsx
  - src/hooks/use-widget-navigation.ts
  - src/lib/startup-motion.ts
  - src/lib/widget-animation-preparation.test.ts
  - src/lib/widget-animation-preparation.ts
---

## Decided
Pointer-driven spatial widget opens now paint their source pose across two requestAnimationFrame callbacks before starting the existing springs. If a mounted worker GlassPanel still has data-material-ready=false, wait until ready or the first frame at/after a 180ms preparation deadline. GlassPanel already signals true after installing its worker lens; it now explicitly starts false. The destination remains mounted once, using the existing snapshots, wallpaper and focus behavior.

## Tried and ruled out
Do not delay every Glisse button press or menu interaction: these are immediate input feedback, and the shared material worker already handles expensive optics off the main thread. Do not wait indefinitely for data, decode all images, or replace the spring and material design for this first-open mitigation. The preparation only concerns currently mounted worker materials, not completion of all future lazy content.

## Watch out
Only fresh pointer spatial opens prepare; closing, reversal, keyboard and reduced-motion paths retain immediate spring startup. Dispose must cancel any queued preparation callback so back/scroll/resize/unmount cannot start an obsolete spring. Unit coverage includes paint separation, readiness, timeout and interruptions at three stages. Desktop throttling cannot establish real-device GPU smoothness. Keep the unrelated local startup-motion.ts reveal-duration edit out of this commit.
