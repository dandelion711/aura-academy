---
title: Cursor light stays on widget faces without a rim reflection
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-glass-polish-browser.mjs
  - scripts/test-surface-glow-browser.mjs
  - src/components/SurfaceGlow.tsx
  - src/components/portal/PortalShell.tsx
  - src/components/ui/portal-glass.css
  - src/surface-hover.css
  - src/components/portal/PortalLocationCapsule.tsx
---

## Decided
The user requested removing the pointer light that traces widget rims while preserving the emitting cursor light. SurfaceGlow now renders only its soft interior wash and selects only the hovered surface. The rim mask, reflection texture, and proximity selection were removed. Existing light colors, cursor tracking, fade timing, and accessibility preferences remain in place.

## Tried and ruled out
Hiding only the rim in CSS would keep unused reflection nodes and proximity work. Remove that layer and its updates instead. The separate homework attention LoadingShine is a status indicator and is outside this cursor-light change.

## Watch out
The browser check must wait for the Homework history heading after the URL changes; widget navigation can still be finishing its reveal. Branch-wide trail check reports existing conflicts in Glisse assessment/performance reports, outside these changed files; compare against HEAD to review this change alone.
