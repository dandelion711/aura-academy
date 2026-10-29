---
title: Overview return capsule follows native text size
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-glass-polish-browser.mjs
  - src/components/portal/PortalShell.tsx
  - src/components/ui/portal-glass.css
  - scripts/test-location-capsule-browser.mjs
  - src/components/portal/PortalLocationCapsule.tsx
---

## Decided
PortalLocationCapsule keeps the back arrow and label in a native content-sized shell. A separate pointer-inert Glisse GlassSurface sits behind them. ResizeObserver retargets a 220ms transform-only resize from the currently visible material width, so text never stretches. Use the shared --ease-out token; changing reduced-motion preference cancels in-flight motion. Labels shrink with ellipsis when available header width is exhausted.

## Tried and ruled out
Glisse 0.4.3 Glass exposes ordinary div props, with no public resize-animation API. Animate its decorative face rather than introducing a new package or transforming the native text and click targets. The material's absolute-position selector needs higher specificity than Glisse's .lg-glass position:relative rule. Avoid compensating label padding with a negative margin and max-width:100%; that can squeeze and wrap the root label.

## Watch out
The focused Chromium preview test checks 1440/768/390/320px, wider and shorter labels, a Chinese label fixture, interruptions, reduced motion and keyboard return. It does not certify physical Safari or every portal screen. The existing broader navigation test can hit the startup overlay in development before its fixed 500ms wait; use the built preview for regression checks. trail check still flags historical assessment and performance-report prose on this branch; this change adds a decorative material behind native content and does not restore the rejected behaviors.
