---
title: Frontend parity scope follows current routes and permissions
author: Yaroslav
date: 2026-11-22
branch: main
touches:
  - src/routes/portal.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/portal/StaffPortal.tsx
  - src/components/portal/TeacherCohorts.tsx
  - src/components/portal/analytics/AdminAnalytics.tsx
  - src/components/certificates/CertificatePortal.tsx
---

## Decided
For a frontend parity brief, inventory the current main checkout by role, active navigation, and connected public entry points. Preserve distinctions users can see: teacher management versus teaching access, permission-scoped student views, shared funds versus cohort coverage, delivered lesson billing versus its optional projection, and recorded exams versus the certificate document workflow.

## Tried and ruled out
Historical docs and screenshots are useful references but can describe superseded UI. Confirm current conditions in the rendered routes and controls. The older lesson-change doc calls cancellation permanent, while the current assigned-lesson dialog previews a replacement. Live exam delivery is isolated from main; existing recorded midterm/final results and anonymous teacher evaluations remain part of the portal.

## Watch out
Use account-specific backend permissions as the authority and treat preview fixtures as evidence of rendering and individual interactions only. The public application form has no persistence contract in the current frontend. Classic appearance support exists without a user-facing appearance switch. Local previews disable live backend access and do not establish production behavior.
