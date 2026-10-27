# Finished cohorts

A cohort can be draft, active, finished or archived. Finished means teaching has ended while administrative wrap-up continues. It remains hidden from default cohort lists and current student summaries; staff can reveal it with **Show inactive cohorts**. Performance history labels it Finished. Reopening and final payment collection remain available.

## Finishing and deprecated data

Upcoming and ongoing non-cancelled lessons block finishing. The engine checks this before changing the active dataset, and the database independently checks authoritative records. This prevents old clients from bypassing the block.

Unused past scheduled lessons, cancelled slots and their empty homework/calendar records and forecasts move to a **deprecated** backend storage state. They leave the active source and public projection tables, but their original values are preserved privately. Delivered teaching, recorded work, invoices, adjustments, payouts, receipts, reports, certificates and closed-period history remain active and accessible according to existing permissions. Money allocated to unused forecasts remains available as credit.

The review lists records to deprecate before saving. The database captures the complete cohort source context and every departing relational row, including cascading child rows. This occurs in the same locked transaction as the finish action; a failure rolls back both the move and its private copy. New learning or financial evidence after review still prevents stale saves.

Deprecated data is held in `private.deprecated_cohort_batches` and `private.deprecated_cohort_rows`. Neither table is queried by normal snapshots or portal APIs. Both have RLS with no frontend policies or read grants. Even a signed-in frontend administrator cannot call the backend export/recovery functions. No deprecated collection was added to the client State type.

Reopening resumes normal future generation. It does not automatically load or restore deprecated history. Applying Finished again can review deprecation for an already finished cohort. Deployment does not bulk-move existing records.

## Backend recovery

Recovery is deliberately outside the frontend. See `docs/deprecated-cohort-data.md` for the privileged backend procedure. It restores captured source and SQL records, rather than regenerating approximations, and records an audit entry. It refuses to overwrite newer cohort edits, new active records or changed financial closure. Preserved export remains available for manual recovery when automatic restoration would conflict. Recovery changes the batch state to restored and retains its private original copies.

## Validation

- All 551 unit tests passed, including the block on unused upcoming lessons; nine isolated tests of the actual Edge handler also passed.
- All 28 standard SQL suites passed (866 assertions), plus 62 finished-cohort assertions and 48 teacher integration assertions. These cover recovery of exact source context, SQL lessons and child homework, legacy recovery, duplicate recovery, later-edit/ID-collision rejection, snapshot exclusion, frontend permission denial, financial safeguards and the restored upcoming block.
- The admin browser flow passed with the deprecation explanation and record list on desktop and mobile. Requests are intercepted; this does not claim live production screen coverage.
- TypeScript, both backend Deno checks, the production build and targeted lint passed. The existing Command.data explicit-any declaration is excluded from the targeted domain lint check.

## Release

This replaces the irreversible cleanup from commit `2ffb36c`. Apply `20261026164321_recoverable_finished_cohort_deprecation.sql`, then deploy both backend services with `finished-deprecation.ts`. The migration retains the prior validation helper internally but wraps all its active-table removals in recoverable storage. The upcoming block is enforced before any move. The old permanent-cleanup helper is no longer directly used by a commit.

## Deployed on 27 October 2026

The shared Aura University backend (`vwazzlonsewdakxmqirg`) now runs `course-platform` version **33** (13 files) and `course-maintenance` version **19** (10 files). All deployed source files were retrieved and matched the release from commit `f3dca74`; existing authentication settings were preserved. Hosted migration `20261027040234_recoverable_finished_cohort_deprecation` corresponds to the local recoverable-deprecation migration above.

Live read-only checks confirmed private-table RLS, denial of frontend read/export/recovery access, exclusion of cold data from normal snapshot loading, the preserving commit wrapper and the upcoming-lesson block. Both unauthenticated service probes returned HTTP 401. External security warnings are unchanged; the two additional informational RLS-without-policy findings are the new intentionally default-deny private storage tables. No production cohort was restored or bulk-deprecated during validation. Frontend behavior was checked with intercepted desktop/mobile tests, not live user interactions.
