---
title: Student wallpaper assets follow the portal mobile breakpoint
author: Yaroslav
date: 2026-10-27
branch: main
touches:
  - src/styles.css
  - src/assets/portal/student-waves-desktop.avif
  - src/assets/portal/student-waves-mobile.avif
---

## Decided
Use AVIF conversions of the supplied desktop and portrait artwork, quality 65 with 4:4:4 chroma, at their original dimensions. Desktop is 18,819 bytes and mobile 16,853 bytes. Scope a fixed, noninteractive pseudo-element to student-workspace with isolation on its shell. The mobile asset switches below 1024px, matching the mobile portal navigation. Vite fingerprints assets referenced from styles.css. Give student page headings a light backing to retain contrast across bright and dark wave regions. Respect reduced-transparency and increased-contrast preferences by hiding wallpaper.

## Tried and ruled out
A hand-traced SVG would approximate the supplied soft shading. The initial desktop WebP was 43,374 bytes, larger than AVIF. Avoid background-attachment: fixed on mobile. The branch-wide trail check continues to flag 20 keyword conflicts in previously committed Glisse assessment/performance documents; this wallpaper change leaves those documents untouched and introduces none of their rejected approaches.

## Watch out
Browser checks use intercepted synthetic student data, not production accounts. Verify only the exercised viewports and screens; physical mobile browser chrome and safe-area behavior require device review. Keep workflow transition canvas backgrounds opaque so snapshots remain readable.
