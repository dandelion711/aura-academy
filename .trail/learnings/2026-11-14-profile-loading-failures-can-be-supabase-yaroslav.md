---
title: Profile loading failures can be Supabase token validation errors
author: Yaroslav
date: 2026-11-14
branch: main
touches:
---

## Decided
On November 14, 2026, production edge logs showed three profile GET requests rejected with HTTP 401 and PostgREST PGRST303 immediately after successful token refresh or password login. Both affected profiles existed and were active; no auth users lacked profiles. AuthProvider.profileFromSession replaces all Data API errors with the generic profile-load message and treats 401 as nonretryable.

## Tried and ruled out
Missing profiles, inactive affected accounts, and missing birth_date columns were ruled out through read-only database queries. Project health was ACTIVE_HEALTHY despite these API failures. Logs did not expose the response body, so the exact JWT validation reason remains unconfirmed. Supabase's November 6 knowledge-base article documents newly minted JWT failures from an older PostgREST clock-skew bug and recommends version 14.18 or newer; this is a hypothesis until the response body and installed version are checked.

## Watch out
Do not reset accounts or weaken RLS to address PGRST303. Check the actual response body and infrastructure version first. No application or production changes were made during this investigation. Local shell network requests failed DNS/certificate checks; Supabase connector queries worked. See https://supabase.com/kb/troubleshooting/postgrest-error-pgrst303-jwt-issued-at-future-dc3630 .
