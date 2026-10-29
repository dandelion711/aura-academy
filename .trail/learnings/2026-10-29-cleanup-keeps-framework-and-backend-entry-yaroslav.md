---
title: Cleanup keeps framework and backend entry points while removing unused UI
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - bun.lock
  - docs/student-glass-controls.md
  - package-lock.json
  - package.json
  - src/components/ui/sheet.tsx
  - src/hooks/use-portal-appearance.ts
  - src/i18n/translations.ts
  - src/styles.css
  - src/router.tsx
  - docs/glisse-ui-assessment-2026-10-27.md
---

## Decided
Removed the unimported Sheet wrapper, its unused CSS selector arms, the unused Translation alias, and the unused setPortalAppearance future-settings seam. Appearance hooks still read glass/classic from localStorage, default to glass, and subscribe to storage events; no settings UI called the deleted setter. Lighthouse 12.6.1 is now a direct devDependency because compare-glisse-performance imports it. Both locks are synchronized; Bun also gained the previously missing Glisse 0.4.3 entry.

## Tried and ruled out
Do not blindly delete jscpd unused findings: src/router.tsx is a TanStack entry point, convertLessonInput has timezone test callers, and teacherCommandTypes is imported by the course-platform Edge Function. Knip's whole-project scan covers these uses. Existing audit screenshots and historical reports are intentional reference documents, not generated junk to delete.

## Watch out
The default trail check compares this branch with main and can report historical conflicts in unchanged docs/glisse-ui-assessment-2026-10-27.md. Scope the cleanup check to HEAD and review its actual diff. The full lint baseline has one pre-existing no-explicit-any error in domain.ts and eight Fast Refresh warnings. Removing the setter also removes its unused in-memory preference and same-document custom event; reintroduce that contract deliberately if settings are later implemented.
