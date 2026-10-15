# Teacher direct payments

Teachers open **My cohorts**, select a cohort they manage or currently teach, and choose **Record payment** beside a student. The form collects the amount, currency, payment date, and a reference or note. Teachers review the receipt before saving. Their recorded receipts appear beside the student after refresh.

Admins and teachers now use the same `RecordPaymentDialog` and `paymentCommand` builder for direct receipts. Admin payment buttons open the same review-and-save flow rather than the generic draft editor. The currency defaults to the cohort’s default, amounts use exact currency precision, and requests contain only `studentId`, `amount` (minor units), `currency`, `date`, `reference`, `payer`, and settled `status`. Preview and apply reuse the same command ID and body. An uncertain save locks those details until retry confirms the receipt; a failed refresh after a confirmed save offers refresh without submitting another payment.

Transport errors are distinguished from HTTP validation errors. `FunctionsFetchError` means the response could not be confirmed; it does not establish that the server rejected the receipt format. Compatibility tests run the identical command through admin and teacher preview, apply, and replay against both local handler code and the retrieved deployed version 20 using isolated Auth/database adapters. No live receipt is created by those checks.

Backend payment-currency update deployed on 15 October 2026: `course-platform` version **22**, ACTIVE, with JWT verification enabled. The release applies only the currency helper and safe teacher currency hint to the current live version 21, preserving its teacher-billing update. All eight retrieved deployed files match the tested release exactly. Nine currency/access checks and two payment/authorization handler checks passed against that isolated release. The live CORS preflight returns HTTP 200, and requests without authorization return HTTP 401. Read-only checks before and after deployment returned revision 279, eight cohorts, and 19 financial events. No live payment was created. This deployment does not publish the frontend dialog changes.

Receipts use the existing course-platform payment ledger and wallet allocation. Amounts are converted to minor currency units without rounding excess decimal places. Only positive settled receipts dated today or earlier are accepted. The authoritative audit records the teacher account, and command IDs make interrupted-response retries idempotent.

Teachers cannot use this action to change tuition, teacher rates, receipt status, refunds, or allocations. Both the shared command engine and the database commit guard restrict receipts to enrolled students in a non-archived cohort the teacher manages or currently teaches. Teachers see only receipts they recorded; other financial data remains restricted.

Published on 13 October 2026 at 18:13 Asia/Shanghai to [Aura Academy](https://aura-academy.uk/portal).

- Hosted migration: `20261013101209_teacher_direct_payment_receipts` (source: `20261013100011_teacher_direct_payment_receipts.sql`).
- Supabase project: `vwazzlonsewdakxmqirg`; `course-platform` version 20, ACTIVE, with JWT verification enabled. The deployment preserved the previous live service files and changed only receipt authorization and teacher receipt visibility.
- Cloudflare Worker: `aura-academy`; version `de8e7d73-9433-442d-9db0-569348174bd1`, serving 100% of traffic. Previous version: `739e672d-c1bc-4f1d-b029-154f62476f3f`.
- Frontend release: isolated copy of commit `bbe76971148fb8de40e92e30e7fa210f3f15163f` plus this feature's files. Unrelated uncommitted workspace changes were excluded.

Live read-only permission checks confirmed all 14 eligible teacher–student pairs may record settled direct receipts. Pending receipts, custom allocations, unrelated student IDs, and refunds were denied for every tested pair. Public commit calls remain restricted to the trusted service; inactive accounts are rejected by the service and commit guard. No real payment was created for deployment verification. Security advisors reported no changes from the pre-release baseline.

Validation: 401 tests passed in the isolated release, 45 isolated PostgreSQL assertions passed, TypeScript passed, and production build and Wrangler packaging checks passed. Intercepted browser coverage verified payment entry, saving, attribution, receipt display, and mobile layout.

Public verification: `/portal`, `/login`, `/sw.js`, `/manifest.webmanifest`, and `/offline.html` returned HTTP 200 on the canonical domain. All 57 published JS/CSS assets matched the isolated build byte for byte, including the payment controls. An unauthenticated request to `course-platform` returned HTTP 401. The live login page rendered in the browser.

## Cohort access groups

The My cohorts list separates **Cohorts you manage** from **Cohorts you can view** using the authoritative `managerIds` assignment. The original direct receipt permission remains available to teachers in their teaching cohorts. Opening a teaching-only cohort shows no detail, timetable, or enrollment editing controls; recording a receipt does not add the teacher to `managerIds`.

Live verification found seven teaching-only teacher–cohort pairs, all denied `course.edit`, and one manager pair allowed it. No teacher could self-assign management. Admins continue to assign managers through **Manage cohort managers**, separately from teaching assignments. Backend version 20 and its existing permission rules remain unchanged.

The grouped release passed 402 tests, four Edge handler tests, 45 PostgreSQL assertions, TypeScript, production build, and intercepted browser coverage of group membership, hidden editing controls, direct receipt review, admin management, and mobile layouts.

The grouped view is live on Cloudflare Worker version `5e3ea9f7-9721-4c72-96cf-19cc3039351a` at 100% traffic. All 57 published JS/CSS assets matched the tested release, including both access-group labels.
