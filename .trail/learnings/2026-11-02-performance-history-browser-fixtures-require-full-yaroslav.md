---
title: Performance history browser fixtures require full certificate metadata
author: Yaroslav
date: 2026-11-02
branch: codex/cohort-history-release
touches:
  - scripts/test-performance-portals.mjs
---

## Decided
Keep the existing performance browser suite usable with portal_course_assessments as well as the original student assessment RPC. Its certificate fixture must provide real certificate fields, particularly credential_code: equal issuance dates use it as a stable secondary sort. The student certificate page heading is Certificates, and the report's visible Back text distinguishes it from the shell's icon-only Back button.

## Tried and ruled out
Do not weaken certificate sorting or change production copy to accommodate partial old fixtures. A student-summary certificate mock is insufficient when the same test navigates to the full certificate portal. Do not select Back by accessible name alone when the report and overview-return control both expose that name.

## Watch out
The complete performance browser suite now passes: independent grades, historical/same-level cohorts, report revisions, deep links/reload, responsive layout, teacher saves, monthly eligibility and assessment evaluation gates. The targeted new history suite also passes against live frontend f563712 for student desktop/390px and teacher/admin history discovery, including 503 retry. Fresh PostgreSQL tests pass 868 assertions across 28 SQL files; release typecheck and 362 tests plus 41 read-only security checks pass. A separate old cohort-feature browser script still stops on its expected Performance text in the certificate-progress page; it was not changed by this fixture update. This follow-up changes tests and documentation only, not deployed application behavior.
