---
title: Mobile glass menu and overscanned student wallpaper
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-glass-polish-browser.mjs
  - scripts/test-widget-wallpaper-browser.mjs
  - src/components/portal/PortalShell.tsx
  - src/components/ui/portal-glass.css
  - src/styles.css
---

## Decided
Student glass chrome uses the shared GlassButton for the mobile navigation trigger. The overview location capsule is hidden below 1024px only on the overview; workflow location and back controls remain available. The fixed wallpaper layer extends 20vmax beyond each viewport edge to give browser edges and overscroll additional coverage.

## Tried and ruled out
A Tailwind lg:hidden utility alone can lose to Glisse's unlayered display rule. Explicitly hide the material button on desktop. Keep classic and staff navigation on their existing Button path.

## Watch out
Wallpaper transition checks must expect negative viewport insets while continuing to check a fixed layer and white workflow interiors. Browser screenshots cannot certify overscroll behavior on every physical device.
