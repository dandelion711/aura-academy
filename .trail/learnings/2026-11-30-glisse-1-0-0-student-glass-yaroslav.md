---
title: Glisse 1.0.0 student glass overhaul preserves Chrome Dawn GPU cliff and adapts to nested glass rules
author: Yaroslav
date: 2026-11-30
branch: overhaul_student_view_glisse
id: l-37f0cded
scope: repo
status: active
src: agent
touches:
  - src/components/ui/portal-glass.tsx
  - src/components/ui/portal-glass-material.tsx
  - src/components/ui/portal-glass.css
  - src/components/ui/portal-glass-shell.css
  - src/components/ui/portal-glass-views.css
  - src/components/ui/portal-glass-overlays.css
  - src/components/portal/PortalShell.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/portal/StudentWorkflow.tsx
  - src/components/portal/NotificationCenter.tsx
---

## Decided
- Upgraded `glisse` to `1.0.0` and adopted Glisse `Sidebar`, `Toolbar`, `TabBar`, `Modal`, `Dialog`, `Sheet`, `Select`, `ContextMenu`, `SegmentedControl`, `SearchField`, `Input`, `Switch`, `Progress`, and `Spinner` exclusively for student glass mode (`user.role === "student"` and `appearance === "glass"`), leaving classic and staff views unchanged and excluding `ScrollArea`, `Checkbox`, and `RadioGroup`.
- Kept all always-visible resting chrome (`GlassSidebar`, `GlassToolbar`, `GlassTabBar`, `PortalLocationCapsule`, resting `GlassButton`s) off SVG `backdrop-filter: url(#...)` via `--lg-filter: saturate(1.5) !important` so resting SVG lens count stays `0` (`< 3` Chrome Dawn GPU cliff).

## Tried and ruled out
- Relying on `.aura-menu-material` defaults from Glisse 0.6.0: Glisse 1.0.0 marks nested glass inside `.lg-menu-surface` with `[data-within]`, stripping `backdrop-filter` and overriding `--lg-glass: var(--lg-within)` (`rgba(16, 37, 56, 0.06)`), and `.lg-menu-surface` sets `--lg-filter: none !important` which inherits into children. Fixed by matching `.aura-action-menu.aura-glass` and `.aura-menu-material[data-within]` with `--lg-glass: var(--lg-surface) !important` and non-`!important` `--lg-filter: var(--lg-finish)`.
- Using bare `.student-location-back` or `.lg-menu-card` selectors in Playwright: Glisse 1.0.0 `Button` clones its `className` onto an internal `[data-pressed]` press-layer button, and `Menu` pre-mounts `[data-phase="ahead"]` cards during rehearsal.

## Watch out
- In the code: `src/components/ui/portal-glass.tsx`, `src/components/ui/portal-glass-material.tsx`, `src/components/ui/portal-glass.css`, `src/components/ui/portal-glass-shell.css`, `src/components/ui/portal-glass-views.css`, `src/components/ui/portal-glass-overlays.css`, `src/components/portal/PortalShell.tsx`, `src/components/portal/StudentPortal.tsx`, `src/components/portal/StudentWorkflow.tsx`, `src/components/portal/NotificationCenter.tsx`, `src/components/portal/CalendarSubscription.tsx`, `src/components/pwa/PwaSettingsDialog.tsx`.
- Glisse 1.0.0 skips SVG `fitBackdropLens` when a surface area exceeds `VAST = 80_000` px² (e.g., the 310×288px Notifications menu), falling back to `data-rim` + CSS blur/surface fill without `--lg-filter: url(...)`.
