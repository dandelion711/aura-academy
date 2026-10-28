---
title: Review Chinese copy against displayed English and screen context
author: Yaroslav
date: 2026-10-28
branch: main
touches:
  - src/components/portal/StudentBillingDetails.tsx
  - src/i18n/portal/en.ts
  - src/i18n/portal/ru.ts
  - src/i18n/portal/zh.ts
---

## Decided
Manually review Chinese student, certificate, login, and shared settings copy against the text actually displayed by the English catalog. Use consistent terms for class, attendance, scores, prepaid tuition, and examination papers. Keep login messages in the lightweight login catalog.
## Tried and ruled out
Catalog keys are not always the displayed English text: UX writing overrides may change the message. Translating keys alone can restore inaccurate or misleading claims. Machine translation also confused attendance and payment terminology.
## Watch out
Other Chinese catalog entries and public-site copy remain machine-generated and need contextual review. User-entered content may remain in its original language. Complete sentences with placeholders allow different word order across languages; avoid composing billing explanations from translated fragments.
