# Student billing in My cohorts

Teachers can see billing totals directly beneath each student in **My cohorts** for cohorts they manage or currently teach:

- **Due now**: unpaid tuition due today or earlier in the cohort timezone.
- **Current balance**: shared funds in that currency, including prepaid tuition across cohorts.
- **Unpaid tuition**: remaining priced tuition for the selected cohort, including future charges.
- **Paid through**: the last date continuously covered by allocated payments for that cohort and currency.

Currencies are shown separately. These figures use the same authoritative wallet calculation as admin and student billing. Allocation runs on the full state before filtering to eligible cohorts, preserving payments and consumption from other cohorts without exposing their records. Totals cover priced tuition only; an empty summary says there is no billing activity rather than claiming a zero balance. An older backend without the summary field displays an unavailable state.

The course-platform function returns an optional `studentBilling` collection containing only cohort ID, student ID, currency, and the four displayed values. It requires a teacher role plus an explicit manager assignment or current receipt eligibility, and an enrollment for that student in the cohort. Original creator status alone does not grant access. Tuition agreements, ledger records, charge-level coverage and other teachers’ receipts remain restricted. No database policies or financial editing permissions change.

The existing payment dialog reloads these summaries after a payment is recorded. Preview mode computes the same summaries from its in-memory state. English and Russian labels are available, and the summary adapts to narrow screens.

Release the updated frontend and `course-platform` Edge Function together. This change does not require a database migration.

Validation includes teacher access and wallet unit tests, actual Edge handler tests with isolated database adapters, and intercepted desktop/mobile browser coverage, including refresh after a payment. Browser fixtures never create live accounts or receipts.

## Backend deployment

Deployed to **Aura University** (`vwazzlonsewdakxmqirg`) on 15 October 2026 at 22:01 Asia/Shanghai. `course-platform` is **ACTIVE**, version **21**, with JWT verification enabled. This release adds the billing summary helper and its response fields to the version 20 handler, preserving all six previously deployed dependencies. No database migration or frontend release was performed.

All eight deployed source files were retrieved and matched byte for byte against the release package. Eight isolated server/access tests passed using the deployed dependency versions; setup fixtures omitted the separate, unreleased scoring-options field to match version 20's existing request contract. A live read-only query confirmed the snapshot source was available, and an unauthenticated `load` request returned HTTP 401. No student accounts, payments, or financial records were created or changed during verification.
