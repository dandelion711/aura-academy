---
title: Overview launchers use one Glisse material behind native content
author: Yaroslav
date: 2026-10-28
branch: main
touches:
  - src/components/portal/StudentHomeworkWidget.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/ui/portal-glass.css
  - scripts/test-overview-glass-browser.mjs
  - src/components/portal/OverviewWidgetMaterial.tsx
---

## Decided
The requested overview redesign gives all six student overview widgets a single Glisse Glass surface behind their native content. OverviewWidgetMaterial is decoration only, mounted after the glass preference resolves; lazy material loading cannot replace buttons, widget boundaries or focus. Pale summary widgets and the dark next-lesson launcher share a 28px radius. Classic keeps the original solid cards. Reduced transparency, increased contrast and forced colors hide the material and restore solid surfaces.

This changes the previously solid overview cards at the user's request. Expanded workflow interiors remain white, and the fixed wallpaper stays outside snapshots. No new content text, navigation behavior or data calculations were introduced.

## Tried and ruled out
Do not wrap the widget content in a lazy Glisse component: a Suspense fallback can replace interactive content. Keep the material as a separate, pointer-inert, aria-hidden sibling. Its radius must inherit through widget-content or the material becomes square. Keep homework alert borders and its existing glow independent of the material.

## Watch out
The focused browser matrix uses intercepted synthetic student data and blocks service workers. It checks six widget surfaces, launch/return flows, native keyboard focus, 1440/768/390/320px, classic at 320px, and Russian/Chinese layouts at 320px. Wait for media-query changes before asserting accessibility fallback styles. These checks do not certify physical Safari, push, offline behavior or device frame rate. The current HEAD already has an unrelated zh.ts Loading homework… key missing from the English message key type; do not alter translation work to validate this design change.
