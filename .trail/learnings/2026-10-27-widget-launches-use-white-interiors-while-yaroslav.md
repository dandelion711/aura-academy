---
title: Widget launches use white interiors while sidebar sections keep wallpaper
author: Yaroslav
date: 2026-10-27
branch: main
touches:
  - scripts/test-widget-wallpaper-browser.mjs
  - src/components/portal/PortalShell.tsx
  - src/hooks/use-widget-navigation.ts
  - src/styles.css
---

## Decided
The user explicitly chose white interiors only for sections launched from Overview widgets. Opening the same section from sidebar navigation keeps the wallpaper. Track the widget's active section in useWidgetNavigation, and expose a page/widget surface to PortalShell's frame. Set the widget state in the existing layout effect so white is ready before the first painted opening frame. Both the live widget frame and its outgoing window use a local white --portal-app-canvas; the shell, snapshot host and overview backdrop keep their stationary wallpaper behavior. A flex column lets the white interior reach the viewport bottom without hard-coded toolbar heights.

## Tried and ruled out
Do not infer the surface from the URL or active section alone: Homework can be white from its widget and show wallpaper from the sidebar. Do not make all non-Overview routes white. Selecting the current section in the sidebar must cancel an in-flight widget transition, clear its origin and surface, and return to page appearance even when no URL change occurs. The prior learning's transparent workflow recommendation is superseded only for the interior of widget launches; its stationary wallpaper and transparent host guidance remains.

## Watch out
The synthetic Chrome regression exercises Homework open/close with frame sampling, the same-section sidebar reset, cross-section sidebar navigation, reversal, viewport interruption, reduced motion and reduced transparency in desktop, portrait and landscape layouts. This does not certify every individual portal screen or Safari/device performance. Branch-wide trail check continues to report lexical conflicts in historical Glisse assessment/performance files; those reports are unchanged by this UI work.
