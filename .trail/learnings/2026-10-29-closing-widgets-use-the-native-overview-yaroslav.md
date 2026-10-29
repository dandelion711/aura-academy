---
title: Closing widgets use the native overview instead of fading the whole grid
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
The user reported every widget blinking after the overview crossfade. Remove the whole-overview opacity handoff for spatial wallpaper-backed dismissals. Keep the real overview at full opacity throughout, hide the cloned backdrop, and place the opaque shrinking wallpaper scene above the native overview. Fade only the shrinking window and scene in the final pixel. Native overview hit targets remain available for reversal.
## Tried and ruled out
Complementary opacities do not produce constant brightness when two translucent glass overview copies are composited over the wallpaper. A smooth root/host crossfade therefore still changes every neighboring widget. This supersedes both the binary and complementary whole-overview handoff learnings. Keep tighter geometry precision and copied source border styling.
## Watch out
Regression now requires native root and host opacity to remain 1 in every spatial closing frame, the cloned backdrop to remain hidden, and only local window/scene layers to retire. Screenshot comparisons check visible neighboring card interiors across cleanup, not merely DOM opacity. Preserve nonspatial/accessibility fallback behavior and interruption cleanup. Branch-wide trail check still reports historical document conflicts unrelated to restoring a stable native overview.
