---
title: Overview glass needs wallpaper inside transition clip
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
Widget navigation snapshots now include an unfiltered viewport-aligned wallpaper inside the overview backdrop. Its animated clip creates a backdrop root, so overview glass needs wallpaper inside that root to show its material from the first dismissal frame. Resize updates the plane height and toolbar offset.

## Tried and ruled out
Relying on the external tinted workflow scene leaves the overview glass sampling a flat material until the live overview replaces its snapshot. Keep the local wallpaper raw to avoid applying tint and blur twice.

## Watch out
The wallpaper browser fixture asserts local wallpaper alignment from every opening and closing frame. Branch-wide trail check still flags historical assessment/performance documents; this fix does not restore the rejected behaviors in those reports. User edits to StudentPortal and portal-glass.css are separate and must remain unstaged.
