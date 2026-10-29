---
title: Sidebar workflows launch their overview widgets
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-widget-wallpaper-browser.mjs
  - src/components/portal/PortalShell.tsx
  - src/components/portal/StaffPortal.tsx
  - src/components/portal/student-navigation.ts
  - src/components/ui/portal-glass.css
  - src/hooks/use-portal-location.ts
  - src/hooks/use-widget-navigation.ts
---

## Decided
The user now wants sidebar workflow selection to open the same widget as clicking its Overview launcher. This supersedes the Oct 27 rule that sidebar selections clear the widget scene. PortalNavItem has an optional widget selector; both desktop sidebar and mobile menu resolve through useWidgetNavigation. Use the launcher's real click handler, preserving cohort-specific Performance destinations as well as source material, opening, dismissal and accessibility behavior. Reselecting an already-open widget keeps its scene and ongoing transition.

## Tried and ruled out
Routing to the section after capturing its card still loses a Performance row's cohort target. Dispatch the launcher's own click instead. When switching from another route or a direct URL, rebuild the real Overview and measure its live card rather than reusing stale snapshots after viewport or data changes. Replace the outgoing route with Overview before the launcher opens; Back then leads to Overview as with a direct widget click. Entries without an Overview launcher retain ordinary navigation.

## Watch out
The launch waits for data-ready boundaries with a MutationObserver, falls back to ordinary navigation if no launcher exists after loading or failure, and cancels queued selection on browser history navigation. Student Attendance selects the light Attendance card, not the dark Up next shortcut to the same route. Teacher Classes and administrator Cohort management match their respective class-widget actions. The focused Chrome script compares all five student widget/menu scenes and exact destinations at desktop, portrait and landscape sizes, plus keyboard selection and teacher/admin examples. It is not certification of every screen or Safari/device behavior. Branch-wide trail check reports lexical conflicts in historical Glisse reports; this change does not edit those reports.
