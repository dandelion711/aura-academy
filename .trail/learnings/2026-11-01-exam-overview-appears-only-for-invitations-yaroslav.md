---
title: Exam overview appears only for invitations and reuses portal Glisse
author: Yaroslav
date: 2026-11-01
branch: main
touches:
  - scripts/compare-glisse-performance.mjs
  - src/components/exams/ExamMedia.tsx
  - src/components/exams/ExamScheduler.tsx
  - src/components/exams/ExamWorkspace.tsx
  - src/components/exams/StudentExamSetup.tsx
  - src/components/exams/exams.css
  - scripts/trace-glisse-update-performance.mjs
  - src/components/exams/ExamControls.tsx
---

## Decided
The owner wants the exam overview widget only when a student has a scheduled exam. StudentExamOverview now renders nothing without an assigned scheduled/open exam whose end has not passed. Staff previews remain read-only and extra-cohort invitations still qualify. Exam UI now reuses the portal GlassButton, GlassClassSelect and OverviewWidgetMaterial, plus installed Glisse Input and Switch controls. Decorative material is portaled directly to dialog/workspace roots so the dialog resize body cannot block or resize its backdrop. Form selectors preserve named hidden values for existing FormData saving.
## Tried and ruled out
Do not show an empty exam placeholder on every overview, use a CSS-only glass substitute, or wrap interactive overview content in a lazy material boundary. Keep acknowledgement and roster checkboxes as checkboxes; use a switch for the persistent error filter. Discrete exam formats, duration and FPS use selectors rather than an unnecessary slider. Context7 had no matching Glisse entry; use its official site/README and installed 0.5.0 declarations.
## Watch out
Classic appearance keeps native input/switch fallbacks and existing plain buttons/selects. Reduced transparency, increased contrast and forced colors have solid surfaces. The previous request leaves runtime checks to the owner: no build/typecheck/browser/device test was run for this change. Only exam files are in this commit; concurrent performance-audit changes were already staged and must not be included.
