# Cohort scheduling and billing review — 12 September 2026

Scope: current working-tree implementation, including the existing uncommitted billing/currency edits. This is a code review and isolated database verification, not a production-data or browser usability audit. Application code and existing changes were left untouched.

## Recommendation

Keep the dated scheduling engine and lesson identities. Rework the admin experience around a cohort plan that combines its timetable, student pricing defaults, teacher rates, and enrollment dates. Most students should inherit the plan without individual billing setup. Retain individual terms only for exceptions.

The current system is a prepaid lesson-credit ledger with manually recorded receipts and calculated teacher earnings. There is no implemented invoice lifecycle, student checkout, refund workflow, or teacher payout reconciliation in the reviewed paths. Decide whether those are required before describing the overhaul as a complete payment-processing system.

## How the implementation connects today

1. Admins create a cohort, add students and teachers, create subjects, assign teachers to subjects, set cohort dates, and create recurring lessons. These are separate operations across the cohort's tabs.
2. `subject_schedule_slots` and `schedule_changes` produce concrete `lessons`. Dated changes, individual exceptions, stable occurrence identities, conflict warnings, audited/idempotent saves, and automatic open-ended schedule renewal are now implemented.
3. Enrollment creates a `cohort_student_billing` account for each student/cohort. Its initial prices and opening coverage come from the student's legacy `billing_accounts` record, not a cohort pricing plan.
4. Lesson, enrollment, attendance, and receipt changes refresh `student_lesson_charges`. A student receives a flat per-lesson charge across the cohort's subjects; teacher compensation separately uses an hourly rate multiplied by lesson duration.
5. `payments` contains receipts associated with a student/cohort. `student_lesson_coverage` pools those receipts per cohort/currency and allocates them chronologically. Allocations are calculated by a view rather than explicit receipt-to-charge records. Cancelled and excused lessons do not consume credit. Started and funded lesson prices are protected during normal repricing.
6. The database derives `paid_through`; the frontend derives a status from that date. Students see cohort-specific coverage, credit, outstanding started lessons, and receipt history. Reminders use the coverage date.
7. `lesson_teachers` stores teacher rate snapshots. The staff API calculates earnings using lesson duration and marks elapsed, non-cancelled lessons as earned. A payment profile stores a next-pay date and active/on-hold flag, but there is no actual payout ledger in this workflow.

The earlier `cohort-schedule-investigation.md` is historical. Its missing-versioning, hard-delete, missing-renewal, and missing-makeup findings should not be treated as a description of the current code.

## Findings and improvements

### 1. High: limited currency changes do not survive recalculation — reproduced

The UI offers a currency change for a certain number of upcoming lessons. The RPC modifies the selected rows but also changes the account's ongoing currency. It stores no durable exception on the unselected rows. `refresh_student_billing` subsequently replaces the currency of other unlocked future charges with the account currency.

Reproduction: after changing the next two eligible lessons to GBP, two future charges were GBP and one remained USD. One ordinary refresh changed all three to GBP. Receipt and lesson writes invoke this same refresh. The existing test checks only immediately after the scoped save.

Improve: persist dated pricing versions or explicit lesson overrides. A refresh must evaluate saved terms, never erase a scope the administrator selected. Define whether “next N” includes paid lessons, what happens on cancellation, and whether it changes the ongoing default; show those rules in the preview.

Evidence: `20260909094321_scoped_student_currency_change.sql:65–101`; `20260908162215_cohort_student_billing.sql:129–138`; `PaymentsWorkspace.tsx:345–354`.

### 2. High: old-currency debt cannot receive an old-currency payment — reproduced

Historical/funded charges retain their original currency after a terms change, but the receipt validator accepts only the account's current currency. The form also fixes receipt currency to the current account currency. A student can therefore retain USD debt while the account accepts only GBP receipts.

The isolated reproduction confirmed rejection of a USD receipt while a historical USD charge remained outstanding. Switching the whole account back to receive that money would also risk repricing future lessons.

Improve: choose receipt currency from supported currencies with outstanding charges or credit, defaulting to current terms. Keep allocation within currency unless an explicit conversion transaction is recorded. Use normalized currency codes, not arbitrary free-text labels.

Evidence: `20260908162215_cohort_student_billing.sql:159–178`; `StudentBillingDetails.tsx:271–279`.

### 3. High for usability: setup repeats the same information for every student

There is no cohort-level student price to inherit. Each student/cohort account has its own default and discounted prices, and the edit form requires both even when they are equal. Teacher rates live in a different workspace from teacher assignment and scheduling. The cohort readiness checklist checks people, subjects, assignments, and schedules, but not student prices, teacher rates, or date completeness.

Improve: enter a cohort lesson price and currency once; enroll many students together; automatically create accounts using those terms. Let admins add an optional discount or custom price on selected students. Select teacher and rate directly on the timetable, automatically creating the necessary membership/assignment. Add a readiness summary for missing terms and uncovered lessons.

Evidence: `CohortWorkspace.tsx:63–80`, `:392–451`; `PaymentsWorkspace.tsx:408–448`; `20260908162215_cohort_student_billing.sql:86–99`.

### 4. High: “overdue” does not establish that money is owed

`billingStatus` marks an account overdue as soon as its paid-through date is yesterday. It does not inspect an unpaid charge or the next lesson. A fully paid cohort remains overdue after its final lesson; a fully paid student on a long break can also be labelled overdue. Conversely, a student with no coverage date is “not set” even if started lessons are unpaid. Reminders similarly follow coverage expiry without checking whether another charge requires payment.

Improve: show separate concepts: balance due now, next unpaid lesson, prepaid lessons/credit, and setup status. Define a payment deadline policy; use that to determine overdue. Suppress collection reminders for completed/settled cohorts. Keep paid-through as supplementary information.

Evidence: `src/lib/billing.ts:14–26`, `:86–108`; `20260908162215_cohort_student_billing.sql:258–278`.

### 5. Medium: schedule review does not preview the resulting finances

The preview explicitly reports existing charges and allocations, not projected balances. Newly added lessons have no existing charge rows to include. An admin cannot see how adding a weekly lesson changes each student's coverage or teacher cost before saving. Cohort date changes are a separate save path without this financial preview.

Improve: one preview showing lessons added/moved/cancelled, new tuition, teacher cost, changed credit/coverage, and students needing action. Default to a concise summary; expand per student or currency. Compute and save through the same evaluator so the committed result matches the preview.

Evidence: `20260908104437_dated_schedule_changes.sql:290–316`; `CohortSchedule.tsx` financial review; `CohortWorkspace.tsx:596–675`.

### 6. Medium: enrollment actions hide financial effective dates

Adding a student to a dated cohort backdates enrollment to its beginning. Removing or resuming membership uses the current time, with pauses stored privately. This is explicitly intentional for full-cohort registration, but the UI cannot express a genuine late join, future withdrawal, or correction to an incorrectly entered pause. Moving the cohort beginning earlier also moves active enrollment/assignment boundaries earlier.

Improve: default enrollment to “whole cohort,” with an optional start/end date. Separate cohort dates from an individual's agreed attendance period. Include billing impact when those dates change. Existing dates should not silently be treated as implicit defaults once an admin explicitly overrides them.

Evidence: `20260909085334_harden_membership_rpc.sql:4–28`; `20260909085142_synchronize_schedule_financial_ledgers.sql:46–62`; `20260907101521_automatic_student_billing.sql:57–80`.

### 7. Medium: cancellation bundles several business decisions

The normal future single-lesson cancellation flow automatically finds a replacement after the cohort end and extends the cohort. Original credit is released into the chronological pool; the makeup is inserted as a new lesson and receives pricing through the ordinary current-terms mechanism. It does not explicitly inherit the original student's agreed price/currency. A price change between booking and cancellation can therefore change the replacement's terms.

This needs an explicit business rule, not necessarily removal of automatic makeups. Offer “reschedule,” “cancel and replace,” and “cancel without replacement” with a cohort default. If a makeup fulfills an already purchased lesson, retain that entitlement/price. Show cohort-end changes and exceptions before saving.

Evidence: `20260908111458_lesson_cancellation_makeups.sql:193–229`, `:243–249`; ordinary charge insertion in `20260908162215_cohort_student_billing.sql:112–127`.

### 8. Medium: teacher earnings are not teacher payments

Elapsed scheduled lessons become earned without confirmation of delivery. Rate edits affect all future scheduled lessons immediately; there is no effective-date selector. Actual payout records, settlement status, and payment reconciliation are absent in the reviewed implementation, despite “Teacher payments” terminology.

Improve: distinguish projected, earned, approved, and paid amounts. Make the earning rule explicit—automatic after the lesson or delivery-confirmed—and record payouts if payroll tracking is in scope. Add effective dates for teacher rates. A duration change should show teacher-cost effects; student tuition currently remains a flat lesson amount.

Evidence: `src/lib/portal-api.ts:862–888`; `20260906061211_cohort_teacher_payment_rates.sql:111–129`; `PaymentsWorkspace.tsx:75–211`.

### 9. Medium: corrections and auditability need a real workflow

The UI records positive receipts and displays history but provides no correction/refund flow. Database admin policies permit updates/deletes on receipts. Chronological allocations are recomputed, with no persistent explanation of which receipt was reallocated and why.

Improve: preserve receipts as accounting events; use linked reversals/refunds and reasoned adjustments. Record allocation changes or make them reproducible from versioned inputs. Keep opening coverage as a migration concept with provenance, rather than copying a legacy coverage date into new cohort accounts indefinitely. Allow a deposit to be recorded before pricing is ready; flag allocation as pending instead of blocking receipt entry.

Evidence: `StudentBillingDetails.tsx` receipt form/history; `20260903101159_aura_portal_schema.sql:383–386`; `20260908162215_cohort_student_billing.sql:49–76`, `:86–87`, `:172`.

### 10. Engineering improvement: batch financial refreshes

Every changed lesson row invokes a refresh for each enrolled student, and each refresh scans/rebuilds that student's charges across cohorts. A large timetable edit repeats the same work many times. This is a confirmed structural inefficiency, not a measured production latency claim.

Improve: apply the lesson change set in one transaction, collect affected student/cohort accounts, and refresh each once. Keep authorization, locking, audit, and idempotency guarantees. Run a representative load test before picking further optimizations.

Evidence: `20260907101521_automatic_student_billing.sql:140–166`; `20260908162215_cohort_student_billing.sql:79–156`.

## Proposed admin experience

### Create a cohort in three short stages

1. **Plan:** name, dates, timezone; choose subjects, teachers, and multiple weekdays in one timetable. Offer duplication of an existing cohort/template.
2. **Terms and people:** one student price/currency, teacher rates inline, default cancellation/payment policy, and bulk student selection. Show individual overrides only when requested.
3. **Review and create:** lesson count, tuition estimates per student, teacher cost by currency, missing setup and conflicts. One atomic publish operation. Save an incomplete draft without triggering collection reminders.

Example: a cohort with 20 students paying AED 80 per lesson and Monday/Wednesday teaching should require one price entry and one timetable save. If two students pay AED 70, override only those two. Adding another student should inherit AED 80 automatically.

### Everyday operations

- **Change timetable:** select a lesson or recurring plan; choose this lesson, from a date, or a temporary range. Show the combined schedule/finance impact; save once.
- **Change pricing:** edit the cohort price with an effective date. Apply to inheriting students; preserve explicit overrides and committed prices. Offer scoped overrides as advanced controls.
- **Record payment:** open the student's cohort account, enter amount; default date to today and currency sensibly. Record once and allocate automatically. Offer a suggested amount for the next collection period without requiring it.
- **Manage exceptions:** one queue for missing prices/rates, unmatched receipts, old-currency balances, uncovered teaching, and failed generation. Normal accounts need no intervention.
- **Student view:** amount due and deadline, next uncovered lesson, remaining prepaid lessons/credit, and an expandable charge/receipt history with reasons for adjustments.

Keep the global finance workspace for cross-cohort reporting, collection, and payouts. Place routine setup and edits inside the cohort.

## Implementation shape and rollout

Use dated cohort pricing terms, student overrides, dated teacher rates, and explicit enrollment periods. Preserve existing schedule and lesson IDs. Store which terms produced each charge, including source lesson/entitlement for makeups. Treat projected future charges separately from financially committed charges; post adjustments for historical corrections rather than silently rewriting settled history.

Expose a single preview/apply command for cohort changes. Carry an expected revision and request ID, validate permissions, preview the same rules used at commit, and recalculate each affected account once. Student balances, admin summaries, and reminders should use the same server-side status rules.

Rollout order:

1. Fix the two reproduced currency issues and misleading billing status; add regression cases that include subsequent receipt/schedule refreshes.
2. Add dated cohort defaults and explicit overrides. During migration, preserve existing student terms as overrides until an admin deliberately adopts a common cohort default. Never infer a uniform historical price.
3. Build the consolidated cohort setup/editor and bulk enrollment flow. Add a real financial preview and preserve draft state.
4. Add correction/refund workflows and teacher payout records if required. Add invoice/checkout integration only if the business needs actual payment collection rather than recording externally received money.

Test changing schedule frequency, duration, price, currency, enrollment dates, and cancellation after prepayment; zero-price scholarships; partial payments; multiple cohorts/currencies; subsequent regeneration; retries and concurrent edits; settled historical periods; makeup entitlements; and completed cohorts with no debt. Reconcile opening balances and current receipt/charge totals before rollout.

## Verification

- `npm test`: 14 tests passed.
- `npm run test:db`: 339 SQL assertions passed across nine suites.
- Additional isolated reproduction based on the existing currency fixture: 16 assertions passed, including three checks confirming the two currency defects described above.
- The database runner uses PGlite with Auth/pgTAP shims and excludes hosted Cron integration. Production migration state, Cron execution, network behavior, browser interaction, and true concurrent sessions were not verified.
