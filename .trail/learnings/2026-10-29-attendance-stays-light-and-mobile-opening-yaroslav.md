---
title: Attendance stays light and mobile opening uses one tint plane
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
  - scripts/.tmp-shared-tint-browser.mjs
---

## Decided
The user clarified that Attendance must open light even when launched from dark Up next. Normalize that launcher's destination material to the light workflow tint and keep the source card itself dark until its content fades. The user also reported an in-motion mobile seam, which settled pixel checks missed. On mobile hide the moving window's duplicate wallpaper plane and use the shared viewport scene throughout opening, closing and the settled state. Fade that scene over expansion 0.06–0.46 so the background behind chrome and workflow changes together.

## Tried and ruled out
A fully tinted window over a scene fading over 0.25–0.9 necessarily has different colors during motion, even when final pixels match. Copying the dark launcher tint into the Attendance destination contradicts the clarified preference. Keep neighboring overview widgets and the moving cutout; do not restore early overview disappearance.

## Watch out
The browser regression samples mobile frames for hidden duplicate material and intermediate shared-scene opacity, and expects a light destination from both Attendance launchers. Preserve concurrent Notifications integration and expanded-menu work. Full unrelated navigation scenarios can be timing-sensitive, so distinguish focused tint checks from the full browser suite. Physical iPhone Safari remains a device check.
