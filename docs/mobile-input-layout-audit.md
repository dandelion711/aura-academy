# Mobile input layout audit — 26 October 2026

The audit found a shared intrinsic-sizing problem affecting text inputs, textareas, native selects and custom select triggers. Long options and browser minimum widths could widen a fieldset and its surrounding grid, even when controls used `w-full`.

## Findings and changes

| Finding | Change |
| --- | --- |
| Shared controls could retain their intrinsic minimum width in flex/grid layouts. | Added `min-w-0 max-w-full` to Input, Textarea and SelectTrigger. |
| Native selects and textareas bypass shared components in scheduling, certificates, filters and cohort forms. | Added shrinkable minimum and maximum inline sizes in the CSS base layer, preserving explicit utility overrides. |
| Fieldsets, forms and labels could propagate minimum-content widths. | Allowed these form wrappers to shrink in the CSS base layer. |
| Safari date/time sizing protection only covered cohort setup. | Extended the existing fix to all date, time and datetime-local inputs, including profile and lesson-change fields. |
| Long custom select values could compete with their dropdown icon. | Allowed the value span to shrink and kept the icon from shrinking. |

Existing 16px input font protection remains in place. No product copy changed. Checkboxes, radios, ranges and hidden inputs are excluded from the new control-sizing defaults.

## Verification

- Reproduced overflow before the changes with production controls/styles in isolated form fixtures in both Chromium and WebKit.
- After the changes, fixtures fit at 320, 360, 390, 430, 768 and 1440px. Assertions check control bounds, horizontal document overflow, deliberate maximum widths and checkbox sizing. Small viewports use mobile/touch contexts.
- Expanded the existing cohort WebKit check from date inputs to visible editable controls and select triggers at 320, 360, 390 and 430px. Both creation details and student forms passed before the broader workflow stopped at its later billing-refresh assertion.
- TypeScript, targeted ESLint and production build passed.
- Profile workflow verification timed out waiting for its `Sign out` button, so authenticated profile coverage is incomplete.
- Branch-wide `trail check` reports conflicts in files outside this input-layout change, including existing payment, PWA, calendar and performance work. No input-layout file was flagged.

Run isolated regression checks with `node scripts/test-input-layout-browser.mjs`. The script starts its own fixture server; install Playwright and its WebKit browser, or set `AURA_PLAYWRIGHT_PATH` to an existing Playwright installation. Chromium uses the installed Google Chrome by default and supports `AURA_CHROME_PATH`.

This verifies shared sizing behavior and the cohort creation stages, not every authenticated form or data state in the app. Physical iPhone/Android checks, including keyboard-open interaction and native picker appearance, remain unverified. Very narrow columns can still truncate a field's displayed value; layouts should stack date/time fields when the full value needs to remain visible.

Review basis: mobile-native input guidance and Apple design foundations (`layout.md`, Adaptability; `text-fields.md`, Best practices). For this web app, those references inform responsive layout and data entry rather than native iOS navigation conventions.
