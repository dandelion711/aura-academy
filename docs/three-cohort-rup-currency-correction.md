# Three-cohort RUP correction — 3 November 2026

Applied to the live Aura University database and verified from a fresh database
snapshot at 10:36 Shanghai time. Published revision advanced from 388 to 389.

| Cohort | Students | Tuition agreements | Charges | Receipts |
| --- | ---: | ---: | ---: | ---: |
| 汉语教程D班第一册下2026 | 5 | 19 | 175 | 7 |
| 汉语教程E班2026 | 3 | 4 | 105 | 6 |
| 汉语教程TerepaAnastasija第一册上 | 1 | 3 | 30 | 2 |
| Total | 9 | 26 | 310 | 15 |

## What changed

Changed RUB to RUP on all 351 authoritative student financial records above,
including historical and retired tuition agreements, committed and future charges,
receipt headers and their student allocations. Changed the nine students' unused,
zero-price legacy billing defaults from USD to RUP. Those defaults had no legacy
payments, charges, cohort billing rows, or memberships outside these three cohorts.

No exchange rate or amount conversion was applied. RUB and RUP both use two
decimal places: a stored amount of 8000 still represents 80, now in RUP. Numeric
prices, exact discounts, original rounded historical amounts, receipt amounts,
balances and coverage dates were preserved. No teacher rates or earnings existed
in these cohorts. Calendar projection placeholder currencies were outside this
student billing correction and were left alone.

The database contains one new audit record,
`three-cohort-rup-currency-2026-11-03`, retaining the prior currencies and affected
record identities. Previous audit entries remain unchanged, including their
historical RUB command payloads. They describe the original actions rather than
current billing settings.

## Why this is an isolated correction

RUP was already supported by the application. Normal tuition changes preserve
settled receipts and historical charges; the legacy currency-change action only
changes eligible future billing. Neither performs this explicitly requested
historical label correction. Adding a routine management action is unnecessary
for these three cohorts and would broaden the application's financial editing
behavior.

`scripts/data-fixes/three-cohort-rup-currency.sql` performs one atomic correction,
locks the published revision, verifies exact cohort names, membership, record
counts and financial shape, and rejects shared receipts, other cohort records,
legacy financial records, deprecated batches and saved drafts. It compares every
existing engine row and all nine student defaults before adding its audit entry;
only the specified currency paths may differ. The revision invalidates stale
previews. An existing correction audit makes repeat execution a no-op.

## Verification performed

- Rehearsed the exact SQL against a local PostgreSQL-compatible copy of the live
  snapshot, including a guard against unintended legacy billing recalculation.
- Verified successful application and repeat execution, plus rollback for a stale
  revision, a cross-cohort receipt, an unexpected affected count and a nonzero
  student billing default.
- Independently compared the fresh live snapshot with the pre-change snapshot.
  Every existing engine field, all billing accounts, cohort references and
  enrollment rows were identical except the requested currency paths. The only
  added record was the correction audit, and the revision increased once.
- Ran the actual balance calculator on both complete snapshots at the same
  instant. All numerical balances, allocations, debt, credit and coverage remained
  identical after substituting RUB with RUP for the affected accounts.
- Checked effective cohort payment currency and payment defaults for all nine
  students: RUP, with identical default amounts.
- All 14 existing currency, RUP acceptance and payment-default tests passed.

No browser screen was manually inspected, and no frontend or deployed application
code changed. Verification covers stored data and application billing calculations.

## Trail review

`trail check` reported pre-existing branch-wide matches. The focused
`trail check --base HEAD` also reported vocabulary matches against prior learnings.
Reviewed them: this correction does not sum shared wallet totals, change payment
default algorithms, partially relabel shared receipts, change statuses, remove
history, or alter UI, locale, analytics, builds or animation behavior. Reusing a
number under another currency is expressly authorized here as a one-time label
correction; normal payment entry and financial immutability rules remain intact.
