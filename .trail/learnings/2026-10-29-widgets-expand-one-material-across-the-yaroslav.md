---
title: Widgets expand one material across the full scene
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-widget-wallpaper-browser.mjs
  - src/components/portal/StudentPortal.tsx
  - src/components/ui/portal-glass.css
  - src/hooks/use-widget-navigation.ts
  - src/styles.css
  - scripts/.tmp-desktop-tint-browser.mjs
---

## Decided
The user requested a new approach: expand the widget onto the whole scene, including behind sidebar and toolbar, instead of tinting separate gaps. Use the existing spring progress with a full-viewport destination to grow one rounded wallpaper material from the source card. Reveal it with a geometric inset clip at full opacity. Use the same global bounds, converted into overview-local coordinates, for overview occlusion. Workflow content keeps its normal navigation insets and native controls remain above the surface. Dismissal reverses the same full-scene expansion. Attendance stays light.

## Tried and ruled out
Separate fading fills around a workflow-sized moving window are superseded by the user's whole-scene approach. A shadow around that smaller content frame creates a second visible edge inside the expanding surface, so omit it when the scene owns the material. Clear the pale source face fill to avoid tinting the already tinted material twice; retain the dark Up next face until it fades.

## Watch out
Keep the raw wallpaper inside the overview backdrop so its glass cards render on the first dismissal frame. Preserve Notifications scene switching, reduced-motion crossfade, accessibility solid surfaces and interruption cleanup. The focused browser trace checks that a single opaque surface changes clip bounds through multiple frames and ends unclipped across the full viewport, while overview neighbors remain until covered. Concurrent StudentPortal and portal-glass.css changes are separate.
