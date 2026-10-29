---
title: Widget expansion occludes neighbors gradually and tints the entire page scene
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-cohort-admin.mjs
  - scripts/test-glisse-browser.mjs
  - scripts/test-widget-wallpaper-browser.mjs
  - src/components/portal/PortalShell.tsx
  - src/components/ui/portal-glass.css
  - src/hooks/use-widget-navigation.ts
  - src/lib/widget-navigation-motion.ts
---

## Decided
The user reported that other overview widgets vanished as soon as a widget opened, and screenshots showed sharp tint boundaries below the toolbar and beside the sidebar. Keep the overview snapshot opaque during spatial launches that use a wallpaper plane. Cut out only the rounded moving workflow bounds with an even-odd clip path, so neighboring widgets stay visible until physically covered and cannot ghost through workflow text. Keep this overview stationary. Crossfade a second wallpaper-only material behind the whole shell over expansion progress 0.25–0.9; retain it after opening and reverse it on dismissal. The moving workflow keeps its source tint, and the surrounding chrome reaches the identical tint before settling.

## Tried and ruled out
Fading the entire overview at progress 0.06–0.22 made every other widget disappear prematurely. Merely keeping that snapshot opaque without a moving cutout exposes old text through the translucent workflow. Confining the material to the app frame produces the toolbar/sidebar seams in the user's screenshots. The new shell material filters only static wallpaper and does not put live scene content through a fullscreen glass filter.

## Watch out
The synthetic Chrome regression now checks full overview opacity and a valid moving cutout during spatial transitions, compares screenshot pixels across toolbar and sidebar boundaries for all six launchers, and retains viewport, accessibility, reversal and cleanup checks. Safari-owned status/address bar tint remains outside the page; the earlier Safari chrome limitation still applies. Keep concurrent PortalShell breadcrumb and portal-glass.css shadow edits separate from this change. Newer localization fixes allow typecheck to pass.
