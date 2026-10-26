---
title: Payment entry defaults keep historical amounts paired with currencies
author: Yaroslav
date: 2026-10-26
branch: main
touches:
  - package.json
  - scripts/test-cohort-admin.mjs
  - scripts/test-public-loading-browser.mjs
  - scripts/test-pwa-experience.mjs
  - src/components/LanguageSwitcher.tsx
  - src/components/portal/CoursePlatform.tsx
  - src/components/portal/RecordPaymentDialog.tsx
  - src/components/portal/StudentBillingDetails.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/portal/student-homework-widget.css
---

## Decided
Use paymentDefaults in the shared admin/teacher RecordPaymentDialog. Select the latest settled receipt by payment date for the selected student and cohort; use only that student's allocation from shared receipts. Explicit account currency restricts history to matching receipts. No matching history means an empty amount and cohort currency fallback. Currency and student selection refresh defaults together, while amounts remain editable. Shared entry uses the latest shared receipt total. Legacy billing uses matching cohort/currency payment history in major units and does not overwrite manual input when its asynchronous load completes.

## Tried and ruled out
Do not use a whole shared receipt for an individual student's default, reuse another student's or cohort's payment, or apply the prior numeric amount under a different currency. Do not broaden teacher financial visibility just to supply defaults: their forms use the receipts already present in the authorized snapshot.

## Watch out
Ledger amounts are minor units; legacy payments are already major units. JPY and KWD precision differs. Preserve pending receipt IDs and values after uncertain saves. Verified with 290 course tests, typecheck, targeted lint, and intercepted admin browser coverage of defaults and student switching.
