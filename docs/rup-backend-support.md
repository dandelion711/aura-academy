# RUP backend support

Deployed on 17 October 2026 to Supabase project `vwazzlonsewdakxmqirg`:

- `course-platform` version **25**, ACTIVE, with JWT verification enabled.
- `course-maintenance` version **14**, ACTIVE, retaining its private job-token authentication.

Both releases replace the older Intl-only currency validation with the shared `isSupportedCurrency` helper and include its currency/country modules. This permits `RUP` in tuition, teacher compensation, opening balances, and receipts. The frontend represents RUP amounts with two decimal places; the domain keeps exact integer minor units and separate RUP, RUB, and MDL balances.

The releases were prepared from the previously deployed versions 24 and 13. Only the currency-validator import, validation call, and two required helper modules changed. Unrelated workspace changes were excluded. No schema migration was required.

Verification: both exact releases passed Deno checks and the new currency acceptance tests, including RUP tuition, teacher rates, receipts, renewal, separate wallets, and rejection of unknown/malformed codes. All 282 local course tests passed. Retrieved deployed sources match every uploaded file exactly. Unauthenticated POST requests to both functions return HTTP 401.

Read-only checks before and after deployment returned revision **298**, **7** cohorts, and **22** financial events. No live cohort or financial commands were submitted during verification.
