---
title: Hybrid Glisse 1.0 WebGL and rim refraction for Safari and Chrome
author: Yaroslav
date: 2026-12-01
branch: overhaul_student_view_glisse
id: l-f97f06a8
scope: repo
status: active
src: agent
touches:
  - src/components/portal/PortalShell.tsx
  - src/components/ui/portal-glass-shell.css
  - src/components/ui/portal-glass.css
  - scripts/test-glisse-browser.mjs
---

## Decided
Add a sidebar-clipped real wallpaper <img> marked data-glisse-backdrop in PortalShell.tsx so the desktop sidebar uses Glisse WebGL 2 createOpticLens (data-drawn="whole", 0 CSS backdrop-filter passes, O(1) 0.1ms scroll cost across Safari, Chrome, and Firefox, matching dark-mode brightness via --lg-gain: 0.42). Keep .portal-app-frame unmarked in ALL browsers (including Safari). On Chrome, allow live SVG backdrop-filter refraction on only the focal back pill (.student-location-material, N=1 resting, max 2 with an open menu — below the >=3 Dawn GPU stall cliff). Collapse .student-sidebar-backdrop-clip with width: 0 instead of display: none so Glisse keeps onMoved tracking active and re-attaches data-drawn="whole" when the sidebar re-expands.

## Tried and ruled out
Putting data-glisse-backdrop on .portal-app-frame in Safari activates Glisse's createDrawnLens DOM engine, whose MutationObserver ({ subtree: true, attributes: true }) triggers survey() across every DOM node & character Range + Canvas 2D software repaints on hover/glow mutations — dropping Safari to 123.1ms/frame (8 FPS) on a 980-node page even on an M5 MacBook (vs 13.4–14.8ms = 67–75 FPS without it). Marking a full-viewport wallpaper <img> with data-glisse-backdrop causes top toolbar pills to switch to data-drawn="whole" and hide scrolling cards behind them. Marking .portal-app-frame with data-glisse-backdrop on Chrome triggers Glisse createLens to rewrite content.style.filter on every scroll frame over the whole page and breaks position: fixed descendants. Hiding .student-sidebar-backdrop-clip with display: none drops Glisse onMoved tracking so WebGL glass fails to re-attach on sidebar re-expand.

## Watch out
Keep .student-workspace::before intact for scripts/test-wallpaper-pwa-browser.mjs and src/lib/widget-wallpaper.ts. Hide .lg-drawn on the expanded sidebar collapse trigger and inner .student-location-back button so they do not punch through the sidebar or double-draw behind the back pill.
