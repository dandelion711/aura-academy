---
title: Widget handoff opacity must remain complementary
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
The user's follow-up identified a blink introduced by the final-pixel rendering handoff. Replace the binary live-overview opacity threshold with 1 minus the retiring snapshot opacity. Both sides now change continuously through the same smooth curve; preserve opacity-based hit testing and disposal restoration.
## Tried and ruled out
Fading only the snapshots while switching the live overview directly from 0 to 1 exposed both at full strength at the threshold. Exact geometry and an invisible-at-cleanup assertion missed that intermediate discontinuity. Regressions now require complementary opacities on every closing frame and an intermediate native opacity.
## Watch out
The final native opacity approaches 1 continuously, so test a 0.001 tolerance rather than exact equality before cleanup. This supersedes the binary last-pixel reveal from the preceding learning, not its border preservation or snapshot retirement. Historical branch-wide report conflicts from trail check are unrelated. Physical-device visual acceptance remains separate from DOM frame assertions.
