---
title: Blend widget snapshot rasterization into native overview before cleanup
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-widget-wallpaper-browser.mjs
  - src/components/portal/StudentPortal.tsx
  - src/components/ui/portal-glass.css
  - src/hooks/use-widget-navigation.ts
---

## Decided
The user still saw text and edge snapping after tighter spring precision. Preserve the source tile's computed border, which otherwise loses grid-specific styling when cloned outside the grid. During the last pixel of closing travel, reveal the live overview and fade the entire snapshot host and scene together using the existing progress; remove those temporary layers only after they are invisible.
## Tried and ruled out
Exact DOM bounds alone do not guarantee identical rendering: transformed cloned text and glass edges rasterize differently from the native tile. Further tightening the spring cannot remove that hard rendering switch. Keep the prior precision correction and add an actual rendering handoff.
## Watch out
Regression samples native/copy border equality, text and tile geometry, intermediate snapshot opacity and invisible snapshots over a visible live overview before cleanup. Physical device appearance is still a visual acceptance check. Branch-wide trail check retains historical report conflicts; this intentionally supersedes the rule that live overview must remain hidden for every closing frame, but only during the last-pixel blend. No workflow content remains visible at that stage.
