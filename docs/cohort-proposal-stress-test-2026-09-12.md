# Cohort rework: design stress test and industry comparison

12 September 2026. This evaluates the proposal in `cohort-schedule-billing-review-2026-09-12.md`, not an implemented replacement system.

## Verdict

**The original proposal is a sensible foundation, but it was not a complete specification for every course edit.** Ordinary timetable, enrollment, and per-lesson price changes fit it. Combined changes reveal ambiguity around purchased entitlements, lesson splits/merges, overlapping changes, transfers, and corrections after settlement.

The revised design below gives the core per-lesson course workflow defined outcomes and safe rejection paths. It does not claim universal support for every commercial model. Fixed-price courses, subscriptions, shared family payments, payment-provider disputes, and cohort mergers need explicit extensions if the school requires them.

“Can handle” means the operation has a defined, auditable outcome, or the system explains a conflict and offers a resolution. It does not mean every arbitrary edit should be accepted. No finite test list establishes correctness for all conceivable edits or combinations.

Of the 100 assessed scenarios, **51 were covered at the original design level, 38 required a more precise rule or workflow, and 11 required an additional capability**. These counts describe the completeness of my proposal, not a production pass rate.

| Domain | Covered | Refine | Extend |
| --- | ---: | ---: | ---: |
| Course dates and calendar boundaries | 4 | 5 | 1 |
| Recurrence and exceptions | 6 | 4 | 0 |
| Course structure and lesson identity | 3 | 4 | 3 |
| Enrollment and participation | 5 | 4 | 1 |
| Tuition and pricing | 5 | 4 | 1 |
| Receipts, credit, and corrections | 6 | 0 | 4 |
| Delivery, cancellation, and replacement | 4 | 6 | 0 |
| Teachers and compensation | 6 | 3 | 1 |
| History, drafts, and administration | 6 | 4 | 0 |
| Combined edits and operational failure | 6 | 4 | 0 |
| **Total** | **51** | **38** | **11** |

## What I tested

1. A **100-scenario design matrix** spanning the ten domains below. Each row compares the original proposal with the additional rule or capability required. These are analytical assessments, not 100 executed application tests.
2. An executable, disposable reference model of selected revised rules: **4,116 calendar cases**, **200 finance sequences of 100 operations each**, one targeted bounded-currency example, and four command-guard cases. All modeled checks passed. Run `node scripts/stress-cohort-proposal.mjs`.
3. Comparison with primary documentation from Google Calendar, Stripe, and TutorCruncher. These establish precedents for the constituent patterns; they do not establish that this exact combined product is an industry standard.

The calendar model compares recurrence stepping with an independent daily-membership oracle. It tests every old/new weekday pair, 28 effective boundaries, and temporary durations of 1, 7, and 14 days. It verifies no duplicates, unchanged dates before the boundary, and exact resumption afterward. It deliberately excludes timezone conversion, stable-ID reconciliation, and real recurrence-library integration.

The financial model uses four student/cohort accounts and three currencies. Operations include lesson movement, free cancellation/restoration, dated price/currency changes, bounded overrides, duplicate receipt retries, free-credit refunds, commitment, and reload. After each step it checks money conservation separately by account/currency, integer amounts, nonnegative credit, no over-allocation, and unchanged committed price/currency. It models the explicit choice that allocating prepayment commits the funded lesson price. It does not model every policy in the matrix.

Command tests model atomic staging, stale-revision rejection, identical retry, and request-ID misuse. They are not evidence of actual SQL locking or transaction behavior. No production data was changed, no new production features were implemented, and no database load benchmark was performed.

## The important changes to my original proposal

### 1. Separate the calendar from the purchased service

Keep physical lesson records and the existing series/lesson IDs. Add a lightweight **tuition obligation/entitlement** between the student agreement and its delivered lesson(s). A normal per-lesson purchase is one obligation linked to one lesson. A makeup can fulfill the same obligation. Splitting one purchased lesson can link two meetings to that obligation; it does not automatically create two purchases.

New physical lessons need new IDs when the relationship is not one-to-one. Link their predecessors/successors and retain the original records. My earlier instruction to “preserve lesson IDs” was too broad if interpreted as reusing one ID for a split or a merged lesson. Preserve lineage and history, not an impossible one-to-one identity.

Do not build a general entitlement platform unnecessarily: start with the one-lesson case and explicit replacement links. Represent splits/merges or reject them with a supported resolution; never silently multiply or erase a charge.

### 2. Make the course's end rule explicit

A course can promise a finishing date, a lesson count, or a teaching-hours total. They are not interchangeable. Adding a holiday to a date-bounded course may reduce delivery; adding it to a 20-lesson course may extend the end. A 60-to-90-minute duration change affects a target-hours course differently from a target-sessions course.

For the current product, default to a fixed regular teaching end and show the resulting lesson count/hours. Keep the final makeup date separate. Offer extension as a reviewed operation. Do not imply that target-session/target-hour scheduling is supported until its stopping rule is implemented. If two constraints cannot both be satisfied, show the shortfall and require an explicit choice.

### 3. Define financial commitment, not just a mutable price field

For the current prepaid model, a selected obligation's agreed amount/currency becomes committed when explicitly agreed, invoiced if invoices exist, allocated any prepayment, or delivered—whichever occurs first. Unallocated deposits are currency credit, not a promise of unlimited future lessons at today's price. The preview must show which obligations become committed when a receipt is allocated.

Moving a committed obligation across a price-change date preserves its terms. Moving an uncommitted projected lesson can change its forecast price by actual service date, which must appear in the preview. A change in purchased quantity/duration can require an additional agreed charge; freezing the rate alone is insufficient. Corrections to committed terms use linked adjustments.

### 4. Specify which rule wins

Use sequential baseline plans plus explicit temporary overrides and individual lesson exceptions. A permanent baseline edit does not silently erase a temporary exception; show the combined result and offer to replace that exception explicitly. Reject unresolved overlaps at the same priority rather than choosing whichever record happens to sort last.

For uncommitted tuition, use the most specific applicable terms: explicit obligation override, student/subject override if supported, student/cohort override, cohort/subject default if supported, cohort default. At each level require an unambiguous effective interval. Commitments take precedence over ordinary repricing. Ending an override reveals the applicable default for that date, not a copied stale value.

“Next N lessons” selects and saves the actual eligible obligation IDs shown in the preview; it does not remain a moving query. Rescheduling those obligations retains the override. A one-to-one makeup carries it only when it fulfills that same purchase. A free cancellation without replacement does not silently apply the offer to a different lesson. A promotion for N *delivered* lessons would be a different, explicitly named product rule.

### 5. Separate attendance, student charges, and teacher earnings

A student no-show, teacher cancellation, excused absence, and late cancellation can have different outcomes. Store the attendance/delivery outcome, student charge decision, teacher earning decision, and replacement entitlement separately. Keep present defaults where appropriate, but do not encode every cancellation as “no tuition and no teacher pay.”

Recommended operational default: teacher earnings become earned on confirmed delivery, with an awaiting-confirmation queue after the scheduled time. If the school prefers automatic completion, make that an explicit policy. Once earnings are approved/paid, later lesson edits post adjustments instead of recomputing the settled amount from the new duration.

### 6. Treat transfers and refunds as explicit operations

Ending enrollment does not delete the student's financial account. For a transfer, close/open attendance periods separately from transferring money. Show source credit, target pricing, and any entitlement mapping. A permitted same-currency credit transfer has paired source/target entries and one atomic save. A currency change is not an exchange transaction.

A credit note/charge reduction and an actual cash refund are different events. Keep references to original charges and receipts. Do not automatically refund money merely because an admin shortens dates, and do not retain an unexplained charge for an undelivered obligation. Present the permitted credit/refund/replacement options from the agreed policy.

### 7. Make preview/apply time-aware and resilient

Validate the cohort revision **and affected financial/enrollment/rate revisions**. Also re-evaluate time-dependent conditions at commit: a lesson may have started or a payment deadline may have passed since preview, even if no row changed. A small expired preview should retain the draft and show the new differences.

Commit the core change and a durable delivery task together; send notifications/calendar updates afterward with retry and deduplication. An external delivery failure must not roll back an already committed financial result or cause a duplicate charge. Recheck notification relevance before delivery and distinguish “saved” from “notification pending.”

## Matrix: original proposal versus required behavior

**C — Covered:** the original proposal already described a suitable mechanism. Still requires implementation/testing.

**R — Refine:** compatible with the architecture, but the original proposal lacked a necessary rule, lifecycle detail, or interaction contract.

**X — Extend:** needs a separate capability/commercial model beyond the original core. Safe rejection is possible now; full support must not be advertised.

### A. Course dates and calendar boundaries

| ID | Edit or situation | Original | Required outcome / refinement |
| --- | --- | --- | --- |
| A01 | Delay course start before teaching begins | C | Preview removed/moved lessons and coverage; preserve explicitly agreed enrollment dates. |
| A02 | Move start earlier after some teaching happened | R | Prospective extension must not invent past attendance or debt; historical import is a separate correction. |
| A03 | Extend regular end date | C | Generate only the extension and price new eligible obligations under applicable terms. |
| A04 | Shorten end after prepayment | R | Show undelivered purchased obligations and resolve credit/refund/replacement; do not silently drop them. |
| A05 | Keep exactly 20 sessions or 30 teaching hours | X | Add a target-based course-end rule; fixed end-date scheduling alone does not fulfill this promise. |
| A06 | Move weekday across a midweek effective boundary | C | Apply by actual local service date; preview transition-week mapping; no change before the selected boundary. |
| A07 | Change timezone or relocate the course | R | Choose preserve local wall time versus preserve instant; show date, enrollment, and price-boundary effects. |
| A08 | Lesson falls in a DST gap or repeated hour | R | Show the ambiguity and require an explicit valid time/offset; retain original zone and resulting instant. |
| A09 | Cross midnight, month/year end, or leap day | C | Use civil dates and named zones; include the displayed final date exactly once. |
| A10 | Open-ended timetable reaches its generated horizon | R | Renewal must be reliable; label forecasts as limited to the horizon and never declare the whole course paid from it. |

### B. Recurrence and exceptions

| ID | Edit or situation | Original | Required outcome / refinement |
| --- | --- | --- | --- |
| B01 | Add a weekly teaching day | C | New lessons only from the effective date, with added tuition and teacher-cost preview. |
| B02 | Remove a weekly teaching day | C | Retire future occurrences without deleting history; expose released credit and affected purchases. |
| B03 | Add/remove a holiday range | C | Bounded pause, explicit resumption, retained cancellation history, and recalculated coverage. |
| B04 | Permanent change overlaps a temporary change | R | Baseline/temporary precedence must be explicit; do not silently erase a later agreement. |
| B05 | Pause indefinitely, then resume | C | Keep history and finances; resume from the chosen date without backfilling the pause. |
| B06 | Weekly becomes alternating weeks, then weekly again | R | Save the anchor week and re-anchoring choice; a change must not unexpectedly flip odd/even weeks. |
| B07 | One moved/cancelled lesson followed by recurrence edit | C | Preserve the deliberate exception and its linked financial obligation. |
| B08 | Exception now lies outside shortened course/enrollment dates | R | Flag it and offer move/keep-with-explicit-extension/cancel; precedence must not hide it. |
| B09 | New plan duplicates or overlaps another lesson | R | Check new-versus-new as well as new-versus-existing rows, across affected cohorts and teachers. |
| B10 | Add one extra non-recurring lesson | C | Create an explicit lesson/obligation and show additional cost; recurrence renewal must not remove it. |

### C. Course structure and lesson identity

| ID | Edit or situation | Original | Required outcome / refinement |
| --- | --- | --- | --- |
| C01 | Rename cohort, level, subject label, or color | C | Identity stays stable; descriptive changes do not reprice historical charges. |
| C02 | Archive or reopen a completed cohort | C | Preserve debt, credit, attendance, and receipts; reopening does not recreate fulfilled lessons. |
| C03 | Duplicate a previous cohort/template | R | Copy selected future configuration with new IDs; never copy receipts, attendance, or old enrollments implicitly. |
| C04 | Add/remove a subject during the course | C | Apply a dated structural change and review the subject's remaining lessons and costs. |
| C05 | Move a lesson to a different subject | R | Preserve history and check new pricing/teacher eligibility; retain committed tuition unless explicitly adjusted. |
| C06 | Split one cohort into two | X | Add a cohort-reorganization workflow with membership, schedule, and financial mapping. |
| C07 | Merge two cohorts with the same students | X | Reconcile duplicate attendance obligations, accounts, and meetings; do not duplicate students' debt or credit. |
| C08 | Split one 60-minute lesson into two 30-minute meetings | R | Link two deliveries to the purchased obligation or explicitly agree two new charges; keep predecessor history. |
| C09 | Merge two purchased lessons into one longer meeting | R | One delivery can satisfy two obligations; no silent deletion of tuition or duplicate teacher payment. |
| C10 | Change physical room/campus/online resource | X | Location metadata is simple; capacity, room clashes, equipment, and travel buffers require resource scheduling. |

### D. Enrollment and participation

| ID | Edit or situation | Original | Required outcome / refinement |
| --- | --- | --- | --- |
| D01 | Enroll for the whole cohort | C | Inherit cohort terms unless explicit overrides exist; show any intended past enrollment. |
| D02 | Late join | C | Use an explicit joining date; do not charge lessons before it. |
| D03 | Schedule future withdrawal | C | Stop future participation at the chosen boundary and preview remaining credit/obligations. |
| D04 | Multiple pauses and resumptions | C | Preserve separate attendance periods and exclude pause dates without erasing prior periods. |
| D05 | Correct an enrollment date after charges were settled | R | Amend participation and post financial corrections; do not delete settled charge records. |
| D06 | Transfer student to another cohort | X | Add a paired transfer operation; attendance move and money/entitlement move are separate choices. |
| D07 | Duplicate or overlapping enrollment entry | R | Enforce unique participation intervals and idempotency; one student must not be charged twice for the same obligation. |
| D08 | Move lesson across a student's join/leave boundary | R | Re-evaluate eligibility and show the student's affected purchased obligation; do not silently transfer the charge. |
| D09 | Excuse one student's absence | C | Apply the agreed free-excusal default for that student only and recalculate credit. |
| D10 | Deactivate/reactivate a student's portal account | R | Access status and enrollment are distinct; disabling login must not erase debt or silently withdraw the student. |

### E. Tuition and pricing

| ID | Edit or situation | Original | Required outcome / refinement |
| --- | --- | --- | --- |
| E01 | Change cohort default from a date | C | Update inheriting uncommitted obligations; retain historical and explicitly overridden terms. |
| E02 | Add/remove an individual fixed-price override | C | Date the override; removing it reveals the current applicable cohort default. |
| E03 | Change the next N lessons' price/currency | R | Persist the previewed obligation IDs; define cancellation/makeup behavior; do not change the ongoing default. |
| E04 | Temporary discount, then automatic return to normal | C | Bounded terms revert to the then-applicable default at the exact boundary. |
| E05 | Move prepaid lesson across a price/currency boundary | R | Preserve committed obligation terms; uncommitted projections may change only with visible preview. |
| E06 | Raise price after partial payment | C | Protect the funded obligation's agreed price; do not reprice its unpaid remainder through an ordinary rate edit. |
| E07 | Scholarship/free lesson or missing price | C | Explicit zero is valid and distinct from null/unconfigured; missing prices block publication or flag pending setup. |
| E08 | Charge different prices for different subjects | R | Add dated subject defaults/overrides and a documented specificity order. |
| E09 | Switch to hourly tuition, fixed course fee, package, or subscription | X | Add the applicable purchase/quantity/period model and conversion workflow; per-lesson multiplication is insufficient. |
| E10 | Combine percentage, fixed, and temporary discounts | R | Define ordering, eligibility, rounding, and whether discounts stack; reject ambiguous combinations. |

### F. Receipts, credit, and corrections

| ID | Edit or situation | Original | Required outcome / refinement |
| --- | --- | --- | --- |
| F01 | Multiple partial receipts settle one lesson | C | Allocate in minor units, retain each receipt, and never overfund the obligation. |
| F02 | Deposit exceeds the generated lesson cost | C | Preserve unallocated currency credit; distinguish deposit from a purchased lesson package. |
| F03 | Pay debt in a previous billing currency | C | Accept supported old-currency receipts and match only that currency's charges. |
| F04 | Refund released/unallocated credit | C | Record a linked refund separately from reducing a charge; preserve the original receipt. |
| F05 | Correct amount/date/reference of a recorded receipt | C | Preserve audit provenance; use a reversal/corrected event for financial corrections. |
| F06 | External payment fails or remains pending | X | Payment-provider status integration is separate; pending funds must not count as settled receipt credit. |
| F07 | Chargeback after lessons were delivered | X | Add dispute/chargeback entries and settlement states; never erase delivery or change agreed prices. |
| F08 | Submit/retry the same receipt twice | C | Same request/provider event ID produces one result; changed payload with the same ID is rejected. |
| F09 | One receipt pays several cohorts | X | Add a parent receipt with explicit allocation legs, conserving its total and currency. |
| F10 | Parent/employer pays for multiple students | X | Add payer identity and authorized allocation across accounts; student identity alone is insufficient. |

### G. Delivery, cancellation, and replacement

| ID | Edit or situation | Original | Required outcome / refinement |
| --- | --- | --- | --- |
| G01 | Cancel without replacement | C | Keep the record and apply the selected tuition-credit policy; no automatic extra lesson. |
| G02 | Replace one prepaid cancelled lesson | C | The replacement fulfills the original obligation and retains agreed tuition/currency. |
| G03 | Student late-cancels but teacher remains payable | R | Attendance/cancellation, student charge, and teacher payment decisions must be independent. |
| G04 | Teacher fails to attend but students should not pay | R | Record delivery failure and separate fee/compensation/replacement outcomes. |
| G05 | Restore cancelled lesson after its credit was refunded | R | Preview a new amount due; restoration cannot recreate money that left the account. |
| G06 | Makeup after regular teaching ends | C | Extend the makeup boundary without adding ordinary lessons for every other subject. |
| G07 | Cancel makeup, replace again, restore original | R | Keep acyclic successor lineage and at most the intended active delivery entitlement; block double fulfillment. |
| G08 | End course after teacher was already paid for future delivery | R | Retain payout and post a recovery/adjustment decision; dates cannot erase a settlement. |
| G09 | Correct completion/attendance after the lesson | C | Audited correction and financial adjustment where needed; preserve original records. |
| G10 | Only part of a lesson was delivered | R | Record actual delivery separately from booked duration and apply the agreed partial-delivery policy. |

### H. Teachers and compensation

| ID | Edit or situation | Original | Required outcome / refinement |
| --- | --- | --- | --- |
| H01 | Replace teacher permanently from a date | C | Update future eligible assignments and cost preview; preserve prior earnings. |
| H02 | One-lesson substitute | C | Link actual teaching to the substitute; do not also pay the outgoing teacher unless explicitly agreed. |
| H03 | Add a co-teacher partway through | R | Support intentional multiple earning lines and participation duration; replacement is not co-teaching. |
| H04 | Future hourly-rate change | C | Date the rate version and show affected projected earnings. |
| H05 | Correct historical teacher rate | C | Audit and post the difference without silently rewriting paid history. |
| H06 | Edit duration after earnings were approved/paid | R | Freeze settled earning amount/quantity, not just rate; create an adjustment for the change. |
| H07 | End assignment before course end | C | Flag uncovered future lessons; avoid silently assigning/payrolling an ineligible teacher. |
| H08 | Cancel lesson after teacher payout | R | Link correction to the earning/payout record and track any resulting balance instead of dropping the earning. |
| H09 | Teacher paid in a different currency from students | C | Separate ledgers/currency totals; no implicit exchange-rate conversion or summed mixed-currency profit. |
| H10 | Fixed lesson fee, minimum pay, travel fee, or revenue share | X | Add explicit earning-rule types; hourly rate multiplied by duration cannot express these agreements. |

### I. History, drafts, and administration

| ID | Edit or situation | Original | Required outcome / refinement |
| --- | --- | --- | --- |
| I01 | Backdate a genuine historical correction | C | Show historical impacts and require an audit reason; retain affected records. |
| I02 | Change tuition after invoice issuance but before payment | R | If invoices are implemented, issuance also establishes a commitment; use invoice adjustment workflow. |
| I03 | Archive course with remaining debt or credit | C | Stop ordinary scheduling as intended while keeping the financial account accessible and correct. |
| I04 | Edit a lesson in a closed accounting/payroll period | R | Store service-effective date and recorded/adjustment date; do not silently rewrite closed statements. |
| I05 | Undo an old change after newer edits depend on it | R | Create a reviewed compensating change; do not delete the prior event and invalidate later history. |
| I06 | Save incomplete edits to an already active cohort | C | Draft revision is separate from the live published revision; draft edits do not affect student debt. |
| I07 | Publish a draft | C | Validate and commit the whole reviewed change once, keeping failed drafts editable. |
| I08 | Audit who changed what and why | C | Retain actor, request ID, effective dates, before/after references, and correction reason. |
| I09 | Remove an account/teacher referenced by financial history | R | Preserve referential history with controlled archival/anonymization where applicable; never cascade away financial events. |
| I10 | Import old coverage without known individual receipts | C | Preserve explicit opening balance/coverage provenance; do not fabricate payment events or historic prices. |

### J. Combined edits and operational failure

| ID | Edit or situation | Original | Required outcome / refinement |
| --- | --- | --- | --- |
| J01 | Two admins edit the same cohort | C | Expected revisions reject stale commits and retain the losing admin's draft for review. |
| J02 | Payment arrives between preview and save | C | Financial revisions are part of validation; refresh impact before applying different allocations. |
| J03 | Lesson starts while a preview remains open | R | Re-evaluate time-sensitive commitments at commit even when no database revision changed. |
| J04 | Network drops after save; client retries | C | Idempotent request returns the committed result exactly once. |
| J05 | Failure halfway through changing lessons and finances | C | Atomic database transaction leaves either the old state or the complete new state. |
| J06 | Daily generation retries or resumes after outage | R | Idempotent regeneration, durable job state, bounded catch-up, and explicit stale-forecast health. |
| J07 | Large bulk edit across students and terms | R | Batch account refreshes, bound preview costs, and benchmark actual SQL; do not claim performance from this model. |
| J08 | Notification/calendar export fails after save | R | Durable delivery task with retry/deduplication; obsolete notices must not be sent after another change. |
| J09 | Admin edits from a stale tab/offline state | C | Reload relevant versions without discarding draft input; show conflicts before reapplication. |
| J10 | Invalid dates, negative amounts, bad currency, or unauthorized edits | C | Server validation and role checks reject the entire operation with an actionable explanation. |

## Concrete combined-change walkthroughs

### Prepayment, price increase, and moving a lesson

Four lessons cost AED 80 each. A student pays AED 160, allocated to the first two obligations. The future price becomes AED 100, then the second paid lesson moves beyond that price-change date. Its tuition stays AED 80. The two uncommitted obligations use AED 100. A later date edit cannot convert the moved paid lesson into a new AED 100 purchase. If the same date is already occupied, resolve the clash without merging purchases implicitly.

### A paid lesson becomes two meetings

A purchased 60-minute lesson costs AED 80. Splitting delivery into two 30-minute meetings can still fulfill the same AED 80 obligation. An hourly teacher at AED 50/hour earns AED 50 total if both meetings are delivered and no other pay rule applies. If the school actually sells two independent sessions or pays a per-meeting minimum, show that contractual change explicitly; the calendar alone cannot decide.

### Duration change under different agreements

Changing 60 minutes to 90 minutes leaves a flat per-lesson tuition of AED 80 unchanged unless the agreement is amended. Under an AED 80/hour tuition agreement the full 90 minutes costs AED 120, so a previously committed AED 80 purchase requires an explicit additional AED 40 agreement or a decision to absorb it. An unapproved teacher projection at AED 50/hour becomes AED 75; an already paid earning needs an adjustment. This is why one global “recalculate everything” rule fails.

### Limited currency change, cancellation, and regeneration

Select obligations 3 and 4 for GBP pricing. Later move 4 and cancel 3 without replacement. Obligation 4 retains GBP; obligation 5 retains its original currency. If 3 is restored it retains its saved override. If a makeup fulfills 3, it carries 3's terms. Renewal does not expand the selection or change the default currency. USD debt remains payable in USD.

### Withdrawal, transfer, and refund

A student leaves cohort A with AED 120 free credit and joins cohort B at AED 100 per lesson. With an approved same-currency transfer, debit A's credit by AED 120 and credit B by AED 120 in one transaction: B can cover one lesson and AED 20 of the next. Alternatively leave/refund A's credit and take a separate B payment. There is never AED 120 spendable in both cohorts. A cross-currency transfer requires a separately recorded conversion agreement; relabelling AED as GBP is invalid.

### Overlapping edits, payment, and time passing

An admin previews a temporary timetable change. Another admin changes a student override, a receipt arrives, or a lesson starts. Save must re-evaluate the affected commitments and preview assumptions. If the impact changed, preserve the draft and show the delta. A successful retry must return the same saved result even if its original preview revision is now old. Notification retries occur after commitment and cannot duplicate the underlying change.

## Is this common or an unusual invention?

**The constituent architecture is conventional. The exact combined cohort workflow is a custom product design.** I would not claim that one universal education-industry standard dictates all its behavior.

| Proposed pattern | Primary precedent | Assessment |
| --- | --- | --- |
| Recurring series plus individual exceptions and scoped future changes | Google Calendar describes instance identities and splitting a recurring series for following-instance edits. [Recurring events](https://developers.google.com/workspace/calendar/api/guides/recurringevents) | Familiar scheduling model. Google documents that its following-instance operation resets later exceptions; preserving the school's exceptions therefore requires explicit reconciliation, not blindly copying its behavior. |
| Effective-dated terms, temporary phases, defaults and overrides | Stripe supports sequential subscription phases, scheduled changes, and default/phase precedence. [Subscription schedules](https://docs.stripe.com/billing/subscriptions/subscription-schedules) | Established time-based pricing pattern. A lesson-based course is not necessarily a subscription. |
| New price versions instead of rewriting past prices | Stripe's API requires a new price for a changed amount. [Managing prices](https://docs.stripe.com/products-prices/manage-prices) | Conventional price-versioning approach; it does not dictate the school's exact commitment rule. |
| Financial corrections that retain the original record | Stripe documents credit notes against open/paid invoices and separates reducing a charge from recording payment/refund. [Credit notes](https://docs.stripe.com/invoicing/dashboard/credit-notes) | Established correction pattern. Portal receipts alone are not invoices. |
| Delivery confirmation separate from a scheduled time passing | TutorCruncher distinguishes planned, awaiting confirmation, complete, and cancelled lessons. [Lesson statuses](https://help.tutorcruncher.com/en/articles/14183043-lesson-statuses) | Direct precedent in tutoring software. |
| Cancellation can still have a financial consequence | TutorCruncher's tutor guide documents a cancelled-but-chargeable outcome. [Invoicing process](https://help.tutorcruncher.com/en/articles/14182933-tutor-guide-invoicing-process) | Direct reason to separate attendance status from the billing decision; applicability depends on product/workflow. |
| Safe retry and prevention of stale overwrites | Stripe documents idempotent requests; Google Calendar documents conditional modification using entity tags. [Stripe](https://docs.stripe.com/api/idempotent_requests), [Google](https://developers.google.com/workspace/calendar/api/guides/version-resources) | Standard reliability techniques, not novel course-specific machinery. |

The more tailored parts are the combined cohort/finance preview, the exact inheritance hierarchy, mapping one purchased lesson to multiple deliveries, and the school's cancellation/transfer policies. These are justified domain rules, but the rules need to be explicit and tested. “Common architecture” does not automatically make a particular business rule correct.

I would avoid full event sourcing of the entire portal, an all-purpose recurrence language, a general accounting platform, or implementing every optional commercial model at once. Relational versioned plans, retained lesson lineage, a small immutable financial-event ledger, and one transactional change service are enough for the stated core. Build advanced operations only when needed, and do not expose unsupported edits as if they work.

## Recommended release gate

The first release should fully define and implement the C/R cases that apply to the school's existing per-lesson cohorts. The X cases should be explicitly unsupported or individually scoped for later development. No “generic edit anything” control should bypass those limits.

I would promote **D06, ordinary student transfers**, into the core rework: moving a learner between cohorts is a plausible everyday administrative action, and the paired credit/participation workflow is now specified above. The X label records its omission from my original proposal, not a recommendation to make administrators work around it forever. Cohort mergers, shared payers, payment-provider disputes, and alternative tuition/pay models can remain separate capabilities unless they are part of the school's actual agreements.

Before rollout, translate the applicable matrix rows into actual database/API/UI acceptance tests. Test real concurrent sessions, financial preview parity under retries and clock changes, DST/zone conversion, migrations preserving live balances, replacement lineage, and representative bulk workloads. Use the model as a specification aid, not as evidence that the current application now passes these tests.

**Result: proceed after refining this conventional architecture with the explicit rules above.** The core can support a predictable course lifecycle once those rules are implemented; optional commercial models require real additional work. The original proposal alone is not complete, and these checks do not establish correctness for all theoretical edits.
