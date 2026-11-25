---
title: Keep resting student chrome off SVG backdrop-filter URLs to avoid Chrome Dawn cliff
author: Yaroslav
date: 2026-11-25
branch: main
touches:
  - scripts/test-glisse-browser.mjs
  - src/components/ui/portal-glass.css
  - scripts/test-glisse-menus-browser.mjs
---

## Decided
In `src/components/ui/portal-glass.css`, override `--lg-filter: saturate(1.5) !important` on always-visible student glass chrome and resting buttons (`.portal-nav-indicator.aura-glass`, `.student-location-material.aura-glass`, `.aura-action-menu .lg-menu > .lg-button`, `.aura-stable-button .aura-button-face`), while leaving opened menus (`.aura-menu-material`) with Glisse's live SVG `url(#glisse-backdrop-*)` refraction. Also disable `box-shadow`/`border-color` transitions on `.student-glass-workspace .student-overview-grid > .portal-card-hover` so hover relies on composite-only `SurfaceGlow` and arrow `translate`.

## Tried and ruled out
Switching only the sidebar to lightweight CSS blur did not fix Chrome lag on macOS because Chrome's Skia Graphite/Dawn GPU pipeline hits a sharp stall cliff (`IOSurfaceImageBacking::WaitForCommandsToBeScheduled::Dawn`) once `>=3` simultaneous SVG `backdrop-filter: url()` lenses coexist with the blurred overview/sidebar RenderPasses (~3.9 passes/frame). Fixed wallpaper, dark-mode wallpaper `filter`, heading `blur(32px)`, and `position: sticky` each affected scroll GPU time by <3%.

## Watch out
Keep opened `.aura-menu-material` untouched so `scripts/test-glisse-menus-browser.mjs` continues verifying real Glisse SVG lenses (`N=1`, below the cliff), and keep `.aura-action-menu .lg-menu > .lg-button` in the reduced-transparency/high-contrast `backdrop-filter: none` fallback selectors.
