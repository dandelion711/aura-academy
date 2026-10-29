---
title: Widget launches retain their source wallpaper material
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/test-widget-wallpaper-browser.mjs
  - src/components/ui/portal-glass.css
  - src/hooks/use-widget-navigation.ts
  - src/styles.css
  - src/lib/widget-wallpaper.ts
---

## Decided
The user now wants Overview launches to retain the tinted wallpaper behind the clicked widget, superseding the earlier white-interior preference. Capture the source material's actual tint and blur. Draw the existing wallpaper image behind that tint, filtering only that static image rather than the live scene. Counter-transform the wallpaper plane during the existing spring so artwork stays at viewport coordinates, then keep the same plane fixed after settling. Dark Up next launches keep their dark tint with white page headings. Sidebar navigation releases the widget material. Solid accessibility preferences hide the plane and restore opaque surfaces and readable headings.

## Tried and ruled out
Do not copy Glisse's computed SVG filter URL onto a full-scene image: its lens is sized to the source card and clips the image. Keep the face's 1.5 saturation while leaving rim decoration on the source card. Do not tint the source snapshot twice. Do not infer widget appearance from the route: the same Attendance workflow can originate from a dark Up next or pale Attendance launcher.

## Watch out
The focused synthetic Chrome regression samples Homework opening/closing at desktop, portrait and landscape, and checks settled material and cleanup for all six launchers. It checks reversal, viewport interruption, sidebar reset, reduced motion and transparency. It is not pixel-perfect refraction or physical Safari/frame-rate certification. Resize refreshes the wallpaper artwork and overscan from the current shell. The known unrelated Chinese Loading homework… translation type error remains outside this work.
