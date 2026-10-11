# Student billing prices

The student billing page shows the standard tuition price crossed out, the exact student price, a whole-number discount percentage, and the amount saved. Purchase units stay explicit: lesson, hour, month, course, or package. English and Russian labels are included. Full-price tuition has no discount badge; free tuition remains a valid price.

`studentTuitionPrices` resolves current agreements in the class timezone, with the billing engine's student/subject precedence. Exact prices are never reconstructed from a rounded discount percentage. The backend's `filterCourseState` now includes standard and signed-in-student agreements only; teachers and unrelated students receive none.

Deploy the `course-platform` Edge Function with the frontend: the previous backend omits tuition agreements, so the new price card cannot populate from that response.

On 11 October 2026, the shared Supabase backend was updated to `course-platform` version 12 and `course-maintenance` version 10, and `student_price_discount_rounding` was applied. The deployed function sources were retrieved and matched against commit `923a33e`. The localhost frontend uses this shared backend; reload an existing student billing page to load the new agreements. A Git push alone does not deploy these functions.

Verification after deployment confirmed that Anastasija's real data resolves to RUB 300 / RUB 245 / 18%, both generated discount columns use nearest-integer rounding, and the course endpoint still rejects unauthenticated requests. Local desktop, mobile, and Russian browser checks passed. The Yandex frontend was not redeployed during this backend repair.

## Anastasija Terepa correction

The live account previously stored RUB 300 less 18.33%, producing RUB 245.01. On 11 October 2026, `scripts/data-fixes/terepa-exact-tuition.sql` was applied after a rollback-only dry run. It adds an exact RUB 245 agreement effective that day, closes the old agreement, records an audit entry, and increments the state revision. It corrected 28 uncommitted charges; the two committed RUB 245.01 charges were preserved. The script is idempotent and refuses an unexpected source agreement or closed accounting period.

The new display is RUB 300 crossed out, RUB 245 per lesson, 18% discount (rounded), and RUB 55 saved.

## Verification

- `npm test`: 333 passing tests, including price selection and access filtering.
- `npx tsc --noEmit`, targeted ESLint, and `npm run build`: passed.
- `scripts/test-learning-portals.mjs --billing-prices`: desktop, 390px mobile layout, and Russian translation passed with intercepted backend fixtures.
- Price-correction SQL: tested against PGlite, a live rollback-only transaction, and a post-application query.
