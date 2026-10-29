---
title: Chinese localization spans lightweight catalogs and push registration
author: Yaroslav
date: 2026-10-29
branch: main
touches:
  - scripts/pwa/service-worker.js
  - scripts/test-pwa-worker.mjs
  - src/components/portal/StudentPortal.tsx
  - src/components/pwa/PortalStartup.tsx
  - src/components/ui/portal-glass.css
  - src/i18n/locales.test.ts
  - src/i18n/locales.ts
  - src/i18n/login-messages.test.ts
  - src/i18n/login-messages.ts
  - src/i18n/portal-counts.ts
---

## Decided
Added Simplified Chinese (zh, zh-CN) alongside English and Russian. English remains the default and administrative learning views retain their English scope. Chinese copy uses the product workflows and Russian semantic context; English strings remain stable lookup IDs. Public marketing, lightweight login/shell, and full portal catalogs remain separate. Chinese counters use measure words without an English separator or plural suffix.

## Tried and ruled out
Registering a locale only in the client is insufficient: web_push_subscriptions and register_web_push both validate allowed locales. A forward migration adds zh while retaining ownership, endpoint validation, and grants. Raw action tokens and English plural suffix placeholders are deliberately omitted from two Chinese messages; other interpolation values are checked for parity. Do not import the full portal catalog into login or startup.

## Watch out
Browser coverage is entry/login, public courses and synthetic student overview at 1440/390/320px, language switching and persistence; it does not certify every workflow or physical Safari. Root redirects signed-out users to login, so an entry screenshot is not a marketing homepage check. Authored announcements, names and course titles are preserved. Certificate document bodies and the guide retain existing English behavior. The notification database migration must be applied with deployment. Branch-wide trail check flags historical Glisse assessment/performance prose outside this localization change; no Glisse behavior is changed here.
