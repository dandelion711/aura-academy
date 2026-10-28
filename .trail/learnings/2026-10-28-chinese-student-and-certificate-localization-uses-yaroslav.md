---
title: Chinese student and certificate localization uses shared catalogs
author: Yaroslav
date: 2026-10-28
branch: main
touches:
  - src/components/pwa/PortalStartup.tsx
  - src/i18n/portal/zh.ts
  - src/lib/notification-presentation.ts
  - src/routes/portal.tsx
---

## Decided
Chinese uses the same portal message catalog as Russian; startup and account-recovery messages stay lightweight and have explicit locale copy. Evaluation notifications resolve the requested locale before translating.
## Tried and ruled out
The issued certificate document is explicitly English and rendered into the downloadable PDF, so changing the portal language must not silently alter the issued document.
## Watch out
Chinese catalog copy was generated and needs contextual review. User-created content and server messages without catalog entries can remain in their original language. Run checks separately when requested.
