---
title: Puppeteer must wait for Glisse menu morph before clicking rows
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
For pointer-based Puppeteer navigation checks with Glisse Menu 0.4.3, wait until .aura-menu-navigation .lg-menu-content has an empty inline transform before clicking a row, and wait for the closing .lg-menu-card to detach before reopening. Glisse's implementation clears the content transform when its shape spring reaches the settled open value.

## Tried and ruled out
The menu role appears before the clipped, scaled rows have reached their final hit targets. getAnimations({subtree:true}) does not cover Glisse's JavaScript springs. Waiting for closing-card removal or two extra frames alone did not solve the opening race. Diagnostic pointer logs showed pointerdown, pointerup and click on .lg-menu-card rather than the intended Homework row while the route stayed unchanged; the product action had never been activated.

## Watch out
Keep real pointer clicks in the regression; disabling menu motion or dispatching synthetic row clicks would hide the timing problem. The empty-transform condition follows the installed Glisse implementation, so revisit it when upgrading the package. This change stabilizes automation and does not change production menu behavior. The workflow animation regression separately observes any Overview mount, opening-transition attribute or snapshot host while switching expanded workflows.
