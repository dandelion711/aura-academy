# Cohort schedules and billing: implementation review

Reviewed 12 September 2026. This review covers the current working tree, including pre-existing uncommitted currency changes, and targeted read-only checks against the connected Aura University database. It supplements the earlier reviews with new scheduling and lifecycle reproductions. No application behavior, migration, live cohort, receipt, or notification was changed.

**Recommendation: retain the scheduling history and lesson identities, fix the boundary and billing defects, and build a unified cohort editor around explicit effective dates and a shared financial preview.** A complete scheduling-engine replacement is unnecessary. The existing admin workflow is fragmented enough that a UI-only cleanup would leave significant problems underneath it.

## How the systems connect

```mermaid
flowchart TD
    A[Cohort dates and dated weekly plans] --> B[Generated lessons and individual exceptions]
    E[Student enrollment periods and excused attendance] --> C[Student lesson charges]
    B --> C
    T[Per-student cohort prices] --> C
    C --> D[Chronological coverage per cohort and currency]
    P[Manually recorded payment receipts] --> D
    D --> S[Student balances and paid-through date]
    S --> N[Coverage status and reminders]
    B --> H[Teacher rate snapshots multiplied by duration]
    H --> I[Projected and earned compensation]
```

- A cohort contains subjects, teacher memberships, teaching assignments, and recurring lesson series. Dated changes generate shared lesson records used by timetables, attendance, homework, student charges, and teacher earnings.
- Student billing is a prepaid lesson ledger. Student tuition is a flat amount per lesson across that cohort's subjects; teacher compensation is hourly and therefore changes with lesson duration.
- Payment receipts are pooled and allocated oldest-first within a student/cohort/currency. Cancelled and excused lessons consume no credit. Allocations are calculated by a view; they are not individually persisted against receipts.
- Paid/part-paid and started lesson prices are protected from routine repricing. Schedule changes preserve IDs and dependent records in covered cases.
- This implementation records externally received payments. The reviewed paths contain no checkout, invoice lifecycle, refund workflow, or reconciled teacher payout ledger. Those are separate product decisions.

## Confirmed defects

### 1. High: weekday changes can affect dates before the selected effective date

**Reproduced through the public preview/save functions.** In an isolated cohort with Wednesday lessons, changing to Mondays from Wednesday **7 January 2099** moves the first changed lesson to **Monday 5 January**. After that change, changing the time from Tuesday **13 January** changes the actual Monday **12 January** lesson. Regeneration preserves this result.

The planner chooses a schedule version using the series' original `occurrence_on` weekday, then shifts the actual lesson timestamp. Thus a Wednesday identity still determines the boundary after the series has become a Monday timetable. The preview does expose the unexpected move, but the normal save accepts it.

**Improve:** define user-facing effective dates against actual local lesson dates. Generate each plan segment within its own date interval, then reconcile lessons with an explicit stable identity mapping. A change from 7 January must not create or change a 5 January lesson without a separate, explicit historical/transition choice. Handle the transition week visibly: retain, replace, or omit the boundary occurrence according to the selected operation. Preserve history and IDs without letting the old weekday control all later edits.

Evidence: [planner](../supabase/migrations/20260908111458_lesson_cancellation_makeups.sql), lines 75–100; [diagnostic reproductions](../scripts/review-cohort-billing.mjs).

### 2. High: a limited currency change expands after an ordinary lesson edit

**Reproduced.** “Change the next two lessons to GBP” initially produces two GBP charges and one remaining unlocked USD charge. Editing the later lesson's title triggers billing refresh and turns the remaining charge into GBP too.

The scoped RPC also sets the account's ongoing currency, without storing durable terms for the unselected lessons. Refresh subsequently replaces their currency from the account. The UI's promise that the change applies “only” to the selected upcoming lessons does not survive normal use.

**Improve:** persist effective pricing terms and explicit per-lesson overrides. A bounded override must not silently alter the ongoing default. Decide whether “next N” means the selected lesson identities or N delivered lessons; display the selected dates and explain cancellation behavior. Recalculation must evaluate these saved decisions.

Evidence: [scoped billing RPC](../supabase/migrations/20260909094321_scoped_student_currency_change.sql), lines 65–101; [billing refresh](../supabase/migrations/20260908162215_cohort_student_billing.sql), lines 129–138.

### 3. High: retained old-currency debt cannot accept a matching receipt

**Reproduced.** A USD historical charge remains unpaid after the account changes to GBP, but a USD receipt is rejected. The receipt form also fixes the currency to the current account currency.

**Improve:** allow a receipt in a supported currency with existing debt or agreed terms, and allocate it only to matching-currency charges. Keep credit in its original currency unless an explicit conversion or refund is recorded. Use one normalized currency field rather than parsing arbitrary labels from price text. Do not make administrators switch the whole account's terms merely to settle an old charge.

Evidence: [receipt validator](../supabase/migrations/20260908162215_cohort_student_billing.sql), lines 159–178; [receipt form](../src/components/portal/StudentBillingDetails.tsx), lines 271–279.

### 4. High: billing status and reminders do not establish that payment is needed

**Reproduced with the current billing helpers:** a fully paid final lesson with zero outstanding balance becomes “overdue” the following day. A started unpaid lesson with no coverage date is labelled “not set.” The status uses only the paid-through date.

**Also reproduced in SQL:** a draft cohort whose five lessons are all paid still receives a payment reminder near its final covered lesson, despite having no uncovered lesson. The test creates only an isolated database notification, not an external message.

**Improve:** calculate setup status, amount due, deadline, next unpaid lesson, and prepaid credit separately. Derive “overdue” from a documented payment-deadline policy. Keep paid-through as supporting information. Student views, staff summaries, and reminders should use the same server-side account summary. Suppress collection reminders for settled completed cohorts and unpublished drafts.

Evidence: [billing status](../src/lib/billing.ts), lines 12–26; [reminders](../supabase/migrations/20260908162215_cohort_student_billing.sql), lines 258–278.

### 5. Medium: the editor does not open the plan the admin was viewing

**Confirmed in code.** “Plan effective on” changes the displayed plan, but clicking its pencil initializes the editor from today. The displayed date is not passed to the editor. The editor also initializes `paused` to false and does not synchronize it when changing the effective date; editing a paused plan can therefore propose resuming it without an explicit resume action.

The single-lesson picker asks for the original occurrence date and queries `occurrence_on`, so after a weekday move the admin needs to know the former date to locate a lesson that is now shown on another day.

**Improve:** open editing from the selected calendar lesson ID or selected plan date; populate all fields, including pause state, from that selection. Offer explicit “Resume” for paused schedules. Let administrators select the actual lesson they see in the calendar; keep occurrence keys internal.

Evidence: [editor initialization and date handling](../src/components/portal/CohortSchedule.tsx), lines 60–75 and 117–128; displayed plan/edit action, lines 645 and 683; [lesson lookup](../src/lib/schedule-api.ts), lines 25–34. This is code verification, not a browser interaction test.

## Structural improvements that would remove admin friction

| Current behavior | Practical improvement |
| --- | --- |
| Cohort editing spans seven tabs; routine financial setup lives in another workspace. | Put timetable, people, and financial terms in the cohort workspace, with a persistent overview of completeness and changes. |
| Every student/cohort needs separate pricing; both standard and discounted amounts are mandatory. | Set one cohort price/currency and use inherited terms for most students. Make a discount or custom price optional. Allow bulk enrollment. |
| Teacher membership, subject assignment, schedule selection, and rates are separate steps. | Select a teacher and rate inline on the timetable; create missing membership/assignment as part of the same save. |
| Readiness checks cover people, subjects, one assignment, and some schedule, but omit prices/rates and complete date setup. | Show actionable missing terms and uncovered lessons. Distinguish intentionally free tuition or unpaid teaching from missing setup. |
| Adding a student backdates enrollment to the cohort beginning; pausing/resuming uses now. | Default to “whole cohort,” but expose join/leave dates and a correction flow. Preserve explicit enrollment dates when cohort dates move. |
| Draft cohorts can already carry live billable charges. | Separate unpublished proposed changes from the published plan. Preview drafts without collecting against them. Returning an active cohort to an editable state must not erase existing debt. |
| Schedule preview reports existing charge exposure, not the new cost or coverage. Newly added lessons have no existing charges to display. | Preview added/moved/cancelled lessons, tuition changes, teacher cost, credit allocation, and coverage before committing. |
| Cohort dates save immediately through a separate RPC; shortening beyond makeups requires editing those lessons first. | Include date and makeup adjustments in one reviewed cohort change. Distinguish regular teaching end from final replacement date. |

Supporting code: [cohort workspace](../src/components/portal/CohortWorkspace.tsx), [billing terms UI](../src/components/portal/PaymentsWorkspace.tsx), [membership alignment](../supabase/migrations/20260909085142_synchronize_schedule_financial_ledgers.sql), [preview](../supabase/migrations/20260908104437_dated_schedule_changes.sql), [cohort date setter](../supabase/migrations/20260908111458_lesson_cancellation_makeups.sql).

Two business rules need explicit treatment in the rework:

- **Cancellation and replacement:** the standard cancellation flow automatically adds a makeup after the cohort end and uses current student/teacher rates. This is documented existing behavior, not necessarily a defect. Offer reschedule, cancel-and-replace, and cancel-without-replacement where appropriate. If the replacement fulfills an already purchased lesson, preserve that entitlement's agreed tuition/currency. Show any added cost or end-date extension.
- **Teacher earnings and payouts:** elapsed non-cancelled lessons become earned even without delivery confirmation. Rate edits apply immediately to future scheduled lessons. Make the earning rule explicit and add effective dates for rate changes. If payout tracking is required, distinguish projected, earned, approved, and paid amounts and record actual settlements. An active/on-hold profile and next-pay date do not establish that payment occurred.

For financial corrections, add linked reversals/refunds and adjustment reasons rather than relying on editing or deleting original receipts. Preserve historical terms and the reason for reallocations. These additions are particularly valuable if the portal becomes the system of record for accounting; checkout and invoicing need not be added merely to improve cohort editing.

## Proposed everyday editing flow

1. **Open the cohort.** See the actual calendar, teaching dates, current tuition, teacher costs, students, and setup issues together.
2. **Choose the change.** Edit a visible lesson or timetable row. Offer “This lesson,” “From this date,” or “Temporary change.” Populate the selected date and current values accurately. Multi-select weekdays for frequency changes.
3. **Edit related terms in context.** Change the cohort price once, preserve student exceptions, set effective dates for enrollment/rates, and handle affected makeups in the same draft.
4. **Review one concise impact summary.** Expand per-student and per-currency details when needed. Show missing prices, uncovered teachers, conflicts, historical effects, and cohort-end changes. Routine safe edits should not require unrelated manual setup or repeated confirmations.
5. **Save once.** Apply the reviewed plan atomically and refresh the student/teacher views. On a concurrent edit, retain the admin's draft and show what changed rather than making them re-enter it.

Example: a 20-student cohort charges AED 80 per lesson and runs Monday/Wednesday. Enter AED 80 once; override only the two students paying AED 70. Changing Wednesday to Thursday from 1 October should preview the affected actual October dates, preserve September, preserve committed prices, and show any changed coverage. Adding Friday should show the additional tuition and teacher cost before saving.

## Implementation approach and rollout

Keep existing cohort, series, lesson, and receipt IDs. Introduce dated cohort tuition terms, explicit student overrides, dated teacher rates, and explicit enrollment periods. Record the terms source on each charge and link replacement entitlements to their originals. Distinguish projected future charges from committed financial history; use adjustments for corrections to settled periods.

Use one cohort change command with a draft, request ID, and expected revision. Preview and apply must share the same evaluator and include the financial inputs that can change the outcome. Lock and validate the affected cohort/accounts consistently. Apply the lesson changes, then refresh each affected student/cohort account once. The present row-level lesson triggers repeat broad student refreshes; this is a confirmed structural inefficiency, not a measured production performance failure.

Suggested order:

1. Fix actual-date scheduling boundaries, persistent currency scopes, old-currency receipts, and status/reminder rules. Add desired-behavior regression tests for each reproduction.
2. Fix edit-context and pause initialization, add cohort-local billing access, and include prices/rates in readiness. These are useful improvements before the larger editor ships.
3. Add inherited cohort pricing and explicit enrollment/rate dates. Migrate existing student terms as explicit overrides until an admin deliberately adopts a common default. Do not infer historical prices or erase opening balance provenance.
4. Build the unified draft/preview/apply cohort editor and batch financial refreshes. Add correction/settlement features according to business needs.

Acceptance tests should cover weekday changes in both directions across a midweek boundary; repeated weekday/time changes; temporary plans; paused-plan edits; viewing a future date then editing; frequency/duration changes after prepayment; currency changes followed by lesson, receipt, attendance, and renewal refreshes; old-currency balances; full scholarships; late joins; makeups after price changes; settled cohorts; drafts; rollback, retries, stale previews, and concurrent edits.

## Verification and limits

- `npm test`: **14 tests passed**.
- `npm run test:db`: **339 SQL assertions passed** across nine suites.
- `node scripts/review-cohort-billing.mjs`: **25 diagnostic SQL assertions passed** across currency, schedule, and draft scenarios. These deliberately confirm current defects; passing does not mean the defects are fixed. The script uses disposable PGlite databases and removes its temporary SQL files.
- Direct billing-helper checks confirmed zero-debt “overdue” and started-debt “not set” cases.
- Hosted read-only checks found the relevant currency migrations and affected functions deployed. The planner's original-date predicate and refresh's account-currency update are also present in hosted definitions.
- The live snapshot contained one cohort, 55 lessons, one student/cohort account, and two receipts. Aggregate checks found zero accounts with unpaid old-currency charges, zero draft cohorts with charges, and zero unpriced lesson-coverage rows. These counts do not prove all live balances or schedules are correct.
- Both daily schedule renewal and hourly notification jobs are enabled; their most recent recorded executions on 12 September succeeded. A successful job status does not validate all business results.
- PGlite uses Auth/pgTAP shims and excludes hosted Cron integration. True concurrency, browser interactions, deployed frontend/source parity, payment-provider integration, and production mutation paths were not tested.
- Existing edits and earlier review documents were preserved. Deliverables added by this review are this document and the diagnostic reproduction script.
