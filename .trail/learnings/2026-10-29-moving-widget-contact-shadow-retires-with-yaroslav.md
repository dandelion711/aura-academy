---
title: Moving widget contact shadow retires with its window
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
The user identified the remaining abrupt shadow loss at closing cleanup. Multiply the reconstructed contact-shadow opacity by the same last-pixel fade used by the closing window and scene. The native overview already paints its resting shadow; the temporary shadow must be invisible before its host is removed.
## Tried and ruled out
The contact shadow is a sibling of the moving frame, so fading the window does not fade it. Its old 1-smooth(0,0.12,p) curve approaches full opacity at the end, leaving cleanup to remove a fully painted shadow. Do not change native tile shadows or fade the whole overview.
## Watch out
Closing trace asserts the contact shadow never outlives the window and ends below 0.001 opacity. Screenshot comparison includes strips just below and beside the selected Homework tile in addition to neighboring interiors. Geometry, native overview hit targets and disposal remain unchanged. Historical branch-wide trail report conflicts are unrelated to this targeted fade.
