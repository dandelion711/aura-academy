---
title: Switch expanded workflows without replaying their launch
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-widget-wallpaper-browser.mjs
  - src/components/portal/PortalShell.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/ui/portal-glass.css
  - src/hooks/use-widget-navigation.ts
---

## Decided
The user clarified that selecting a different workflow while a widget is already expanded must swap its content directly, without returning to Overview or replaying the opening animation. Overview launches still use the original widget animation. Keep the expanded surface, skip page entrance motion for the direct switch, update the destination material, and retain the Performance cohort destination.

## Tried and ruled out
The prior sidebar implementation rebuilt Overview for every workflow change. That preserves a launcher's action but visibly replays expansion and is now superseded for switches from an already-expanded widget. Disabling only the spatial spring would still run a fresh opening crossfade and mount Overview. Instead retain shallow launcher identity/material metadata from the last real Overview, navigate directly, and update the existing expanded frame without snapshot or entrance layers. Geometry is measured from the live Overview only when dismissing; no cached rectangles are used.

## Watch out
When a workflow's return target changes, bring that live Overview card into view before measuring dismissal, especially after switching to a lower card or rotating. The Chrome regression observes DOM changes across all five student workflow switches to reject any Overview mount, opening transition or snapshot layer, and also checks dark Up next to light Homework material, Performance cohort selection, and teacher/admin examples. Direct URL routes that have no expanded-widget origin still use the earlier launcher path; navigation entries with no launcher retain ordinary page navigation. Existing Glisse report and superseded-rule lexical matches from trail check must be explained in the commit.
