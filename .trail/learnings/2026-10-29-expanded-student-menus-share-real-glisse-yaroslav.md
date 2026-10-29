---
title: Expanded student menus share real Glisse Glass material
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-glisse-menus-browser.mjs
  - scripts/test-widget-wallpaper-browser.mjs
  - src/components/portal/PortalShell.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/ui/portal-glass-material.tsx
  - src/components/ui/portal-glass.css
  - src/hooks/use-widget-navigation.ts
  - src/lib/widget-wallpaper.ts
---

## Decided
The student PortalActionMenu wrapper now mounts Glisse Glass inside Menu's .lg-menu-surface through a React portal. A child-list observer tracks the surface's mount and removal. Menu still owns shell dimensions, morph physics, gestures, actions and focus. The glass follows the morphing surface, uses a 50% light tint and 12px blur, and receives Glisse's generated lens and rim. Language, notifications, account and mobile navigation share this wrapper.

## Tried and ruled out
Merely retaining Menu's built-in surface leaves a simple blur with the prior 90% white tint; it does not initialize Glass's refraction lens. Do not add a second backdrop filter to the outer surface: its fill and filter are cleared while the inner Glass supplies the material.

## Watch out
The reduced-transparency, high-contrast and forced-color overrides must target .aura-menu-material, which now paints the surface. The focused browser suite checks material initialization alongside existing menu workflows at 1440/768/390/320px; this is Chromium coverage, not physical Safari certification. Keep concurrent wallpaper and heading work separate when committing shared CSS.
