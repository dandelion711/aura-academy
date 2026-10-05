# Shared student funds and certificate access

The student certificate portal opens to all certificates, newest first. Certificate lists ignore the cohort parameter in older links; course progress still supports cohort filtering. Search also matches course names. The student overview counters were removed to bring certificates closer to the top of the page. Staff retain their assessment and issuance workspace.

The verification page prepares one PDF when the certificate loads. Its ready Download PDF link uses a blob URL and the browser's download attribute, so clicking starts the download without opening a viewer or print dialog. English and Chinese artwork are explicit PDF image layers, and the verification link remains clickable. Desktop and mobile downloads use identical bytes. The interface offers a retry if preparation fails and releases temporary elements and URLs when leaving the page.

## Allocation

Both billing paths pool receipts by student and normalized currency. Courses retain individual prices, obligations, coverage dates, and original receipt provenance. Funds cover eligible tuition chronologically with deterministic tie ordering. Different currencies and students stay separate. Cancellation releases funds into the same wallet. Pending receipts do not fund tuition. Refunds check the combined withdrawal across every allocation in that currency.

Course balances retain additive per-course fields for totals: residual credit or debt is attributed to one row. `sharedCredit` and `sharedAccountFunds` expose the wallet total on each course; these shared fields must not be summed across courses. Student billing shows the shared funds and payment history while keeping course coverage separate. The server computes wallets before applying course visibility so historical funds cannot disappear or be spent twice because a course is hidden.

The legacy SQL view keeps unpriced-cohort blocking local to that cohort. Blocked charges do not reserve funds that priced courses can use. The migration refreshes existing derived coverage dates without changing receipts or agreed prices.

## Cohort progression

An additional chain was not introduced. Existing enrollment transfer already retains history and can move participation without moving money. Tests confirm the next cohort uses available funds without a transfer event. A chain would require extra decisions for concurrent courses, merges, and corrections; it is unnecessary for sharing the account balance. A tested midmonth move between monthly courses retains both monthly fees under the existing full-participation-month rule. Proration requires an explicit adjustment; linking courses must not silently waive an agreed fee.

## Verification and rollout

- 287 unit tests passed, including multi-cohort conservation, cancellation, combined refunds, currency separation, pending payments, historical visibility, and ordering across timezones.
- The complete SQL and course-engine integration suites passed.
- The existing-data billing upgrade fixture passed all eight assertions, preserving receipts and agreed prices while allocating historical unassigned money once.
- All 5,000 stress operations preserved financial conservation, settled history, and retry/reload behavior.
- Student, teacher, admin, and public browser workflows passed, including English/Russian, mobile layouts, old cohort links, multi-cohort search, and native PDF downloads.
- Student and teacher learning-portal browser workflows also passed, including billing, English/Russian, teaching pages, and mobile layouts. A stale settings-navigation step in that test was updated to match the existing Settings menu.
- TypeScript checking, production build, and diff whitespace checks passed. English, Chinese, and mobile PDFs were rendered and inspected.

The local SQL/RLS checks used the repository's isolated PostgreSQL runner. After rollout, hosted security advisors were checked: their findings match the pre-deployment baseline. Hosted concurrent-session behavior was not stress-tested.

The migration was applied individually to Aura University (`vwazzlonsewdakxmqirg`) on 5 October 2026, with remote version `20261005090102`. The local filename matches that applied version. The updated `course-platform` function is ACTIVE at version 9, with JWT verification enabled. `course-maintenance` is ACTIVE at version 7 with its existing private-job-token authentication, ensuring scheduled renewals use the same engine.

The Cloudflare frontend is live at https://aura-academy.yaroslav-dolzhenkov.workers.dev, version `b9362cc3-92a3-4dfe-979a-ebe1086bf34b`. The existing Yandex frontend was not changed by this rollout.

Before/after hashes confirm that receipts, course financial events, and agreed legacy lesson prices are unchanged; the certificate count is also unchanged. The live course snapshot passes wallet conservation and student visibility consistency checks. Five live pages and 29 referenced assets/artwork files passed HTTP and build-content checks. An existing live certificate verifies and downloads a PDF with explicit background/content image layers; its mobile download is identical. The deployed site's certificate workflows passed synthetic browser checks for student, teacher, admin, and public roles.

The ledger computation changes allocation across existing courses without editing their settled financial events.
