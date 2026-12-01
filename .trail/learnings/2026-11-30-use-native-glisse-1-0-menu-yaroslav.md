---
title: "Use native Glisse 1.0 menu surface, buttons, and switch sizing instead of 0.6 overrides"
author: Yaroslav
date: 2026-11-30
branch: overhaul_student_view_glisse
id: l-8e4273e8
scope: repo
status: active
src: agent
touches:
  - scripts/test-glisse-menus-browser.mjs
  - scripts/test-profile-settings.mjs
  - src/components/portal/PortalShell.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/pwa/AccountSettingsDialog.tsx
  - src/components/pwa/ProfileSettingsContent.tsx
  - src/components/pwa/PwaSettingsDialog.tsx
  - src/components/ui/portal-glass-material.tsx
  - src/components/ui/portal-glass-overlays.css
  - src/components/ui/portal-glass-shell.css
---

## Decided
- Dropped the Glisse 0.6.0 `.aura-menu-material` portal hack and fake CSS border on `MaterialMenu`, letting Glisse 1.0.0's native `.lg-menu-surface.lg-glass` paint its optical `--lg-rim`, live SVG refraction (`--lg-filter`), `blur(12px)`, and morph-to-rim `--lg-landed` transition directly.
- Unwrapped `MaterialButton` to render Glisse 1.0.0's native `<Button>` directly (retaining only the `.student-location-control` spring mirror for `PortalLocationCapsule`) so icon-only circles (`data-icon="only"`), `size`, `loading`, and `--lg-rim` work natively.
- Exempted Glisse controls (`.lg-switch`, `.lg-button`, `.lg-input-clear`, `.lg-tab`, `.lg-sidebar-trigger`, `.lg-toolbar-item`, `.lg-combobox-toggle`) from the blanket `min-height: 44px` portal rules in `src/styles.css` so Switch keeps its native 62x26px proportions (with Glisse's `::before` 44px touch area).
- Guarded `performance:all` widget navigation, `StudentPortal` history cohort selection, and `loadStudentData` UUID filtering so `"all"` can never reach Postgres `class_id` UUID queries.

## Tried and ruled out
- Portaling `<Glass className="aura-menu-material">` inside `.lg-menu-surface` with `background-image: none`: stripped Glisse 1.0.0's native `--lg-rim` and lowered blur to 4px.
- Setting global `--lg-blur: 2px` on `:root` and `.aura-glass`: overrode Glisse 1.0.0's per-component blurs (12px menus, 16px sidebar/sheets, 30px modals).

## Watch out
- In the code: `src/components/ui/portal-glass-material.tsx`, `src/components/ui/portal-glass.css`, `src/components/ui/portal-glass-shell.css`, `src/components/ui/portal-glass-overlays.css`, `src/styles.css`, `src/components/pwa/PwaSettingsDialog.tsx`, `src/components/pwa/ProfileSettingsContent.tsx`, `src/components/pwa/AccountSettingsDialog.tsx`, `src/hooks/use-widget-navigation.ts`, `src/components/portal/StudentPortal.tsx`, `src/lib/portal-api.ts`.
- Resting chrome still keeps `--lg-filter: saturate(1.5) !important` so resting SVG lenses remain `0` (Chrome Dawn GPU cliff), while opened menus retain native SVG refraction + optical rim.
