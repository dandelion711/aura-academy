---
title: Calendar backend activation requires gateway path normalization
author: Yaroslav
date: 2026-10-27
branch: main
touches:
  - supabase/functions/calendar-feed/handler.ts
  - supabase/functions/calendar-feed/handler.test.ts
  - scripts/test-calendar-feed-database.mjs
  - docs/personal-calendar-feeds.md
---

## Decided
The live calendar backend is activated in the Aura University Supabase project. Its existing calendar migration was applied and its history version matched to the checked-in file. A dedicated random signing secret was uploaded from a restricted temporary file and the file removed; only calendar-feed was deployed. Management requests must accept both the public /functions/v1/calendar-feed root and the gateway-forwarded /calendar-feed root, while still rejecting subpaths and requiring verified student Auth. The calendar database fixture now uses the administrator's explicit cancelled outcome because the newer teacher cancellation creates a replacement and the fixture's bounded enrollment cannot cover it.

## Tried and ruled out
Comparing only the public URL pathname works in local tests but returns 404 for deployed management calls. Safari sign-in does not authenticate the Supabase CLI. Direct requests from this machine did not honor its macOS proxy automatically; using the configured proxy fixed secret upload and live verification without weakening TLS validation. Trail check lexical conflicts in the calendar fixture and synthetic student-handler test do not alter staff previews, enrollment filtering, financial allocation, or authorization. Other Glisse documentation changes detected by the branch-wide check are unrelated and excluded from this commit.

## Watch out
Keep the signing key stable across deployments; rotating it invalidates existing subscriber URLs. The deployed calendar-feed is version 3. Live smoke tests verified signed anonymous calendar retrieval, stable URLs, conditional 304 responses, tamper/revocation rejection, and audit guards with two temporary accounts that were removed afterward. These accounts were unenrolled, so live verification covered empty-feed delivery; lesson eligibility and event lifecycle remain covered by isolated engine/database tests. Production native-calendar polling and deletion reconciliation are still unverified. No frontend publication or Git push is part of this activation.
