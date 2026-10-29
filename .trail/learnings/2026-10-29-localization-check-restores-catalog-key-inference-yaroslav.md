---
title: Localization check restores catalog key inference
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - src/components/ui/portal-glass.css
  - src/i18n/I18nProvider.tsx
  - src/i18n/marketing-zh.ts
  - src/i18n/portal/en.ts
  - src/i18n/portal/homework-loading.ts
  - src/i18n/portal/ru.ts
  - src/i18n/portal/zh.ts
  - src/lib/course-platform/domain.ts
---

## Decided
Preserve the literal homework message keys when building the English catalog with Object.fromEntries, so translated catalogs can be checked against their complete key set. Format localization files with the project formatter.
## Tried and ruled out
Trail check reports lexical matches in existing Glisse assessment documents outside this change; these do not describe changes to localization or command payloads.
## Watch out
The command payload remains dynamically typed, with a narrowly scoped lint exception; replacing it with unknown requires validation and narrowing throughout command handlers.
