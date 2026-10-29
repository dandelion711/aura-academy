---
title: Notifications shares the student workflow scene without relaunching widgets
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-widget-wallpaper-browser.mjs
  - src/components/portal/PortalShell.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/ui/portal-glass.css
  - src/hooks/use-widget-navigation.ts
  - src/lib/widget-wallpaper.ts
  - src/styles.css
---

## Decided
The student glass Notifications workflow uses the same light tint and blur as expanded Overview widgets, including on a direct inbox URL. It has no Overview launcher: use the shared workflow material defaults and swap directly when entering or leaving it. Retain cached launcher identity for cohort-specific Performance navigation after visiting the inbox. Ordinary Overview card launches still expand normally.

## Tried and ruled out
Treating Notifications as an ordinary page cleared the expanded-widget origin, so the next workflow mounted Overview and replayed expansion. Requiring a card to capture wallpaper also leaves direct inbox loads without a tint. The navigation hook now accepts an optional standalone workflow and can capture its material without a card. Reset the scene effect identity during cleanup so React development effect replay restores the standalone wallpaper.

## Watch out
Notifications has no dismissal card; returning to Overview clears its wallpaper directly. Keep the default tint and blur in shared CSS properties, honor reduced-transparency/contrast/forced-colors preferences, and preserve classic/staff behavior by enabling the standalone inbox only for student glass. Browser regression checks should include all five workflows through Notifications, direct inbox loads, Overview-to-inbox, dark Up next to light inbox, and material cleanup. Concurrent edits to menu surfaces and heading shadows are separate work.
