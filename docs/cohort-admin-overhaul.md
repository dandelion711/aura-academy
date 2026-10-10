# Cohort administration overhaul

The authenticated admin workspace now starts with a cohort directory. Open a cohort to inspect its overview, student roster, timetable versions, lessons, billing, and published history. The teacher and demo workspaces keep their existing behavior.

## Finding information

- The directory searches cohort names and IDs, languages, levels, subjects, assigned teachers, and enrolled students' names, emails, and IDs. Status, language, and attention filters combine with search. Returning from a cohort retains directory search, filters, sorting, and page.
- Tables search and sort the complete loaded collection before pagination. They default to 25 rows, support 50 and 100 rows, and allow jumping directly to a page. Table headers stay visible while scrolling. Small screens scroll inside the table and retain every column and action.
- Students show participation status, inclusive enrollment dates, pause periods, due amounts, and shared credit. Counts of students deduplicate enrollment periods; current counts include paused enrollments and respect the cohort timezone.
- Timetables expose teachers, subjects, weekly patterns, effective dates, temporary overrides, pauses, and locations. Lessons expose both displayed and cohort times, delivery state, attendance counts, and direct editing actions.
- Billing has separate tables for balances, tuition and discounts, payment allocations, teacher rates, and earnings. Currency amounts are never summed across currencies. Shared credit is explicitly labeled to avoid interpreting repeated amounts as separate balances.
- History is scoped to the selected cohort, searchable, sorted, and paginated instead of showing the latest 50 changes across the school.
- Entity pickers search every option, display at most 20 matches per page, and retain multi-selection when search changes. The allocation editor uses the same student and cohort pickers.

## Editing and safety

Editing opens a focused dialog. Row actions carry the selected record's cohort explicitly, which also supplies the input timezone. Actions continue through the existing command, preview, historical-correction acknowledgement, and apply APIs. Pending changes live in the Drafts dialog; applying a reviewed draft returns to the workspace. Guided creation and its existing retry/idempotency behavior are retained.

## Design rationale

This is a web admin tool. Apple design references were used for information hierarchy, readability, search, and tables, rather than native platform navigation conventions.

- `lists-and-tables.md`, Content: “Use descriptive column headings in a multicolumn table.”
- `search-fields.md`, Best practices: “Consider letting people filter search results.”
- `layout.md`, Visual hierarchy: “Align elements to make them easier to scan”.

The visual distinction is a teaching directory: cohort identity and dates lead, followed by enrollment and teaching context. Financial detail stays one section away rather than filling the landing screen. Existing Aura typography and navy accents are retained. No new motion is introduced.

The light portal's key colors are white `#FFFFFF`, primary navy `#173C5A`, secondary text `#475569`, and action text `#075985`. Their text contrast against white is 11.47:1, 7.58:1, and 7.56:1 respectively. The success and attention pairs have 7.29:1 and 8.75:1 contrast. Controls have 44px minimum targets, visible focus, named inputs, sort announcements, live result counts, and text status labels. Body and table values use 14px text; metadata and headers use 12px. The portal retains its existing light appearance.

Regular layout: directory search and filters → sortable columns → pagination; cohort identity → section navigation → one focused table.

Compact layout: stacked controls → horizontally scrollable section navigation and table → pagination. Column data and editing actions remain available.

## Verification

Run Vite on port 8080, then:

```sh
npm test
npx tsc --noEmit
npm run build:yandex
npm run test:cohort-admin:browser
npm run test:cohort-setup:browser
```

Browser scripts accept `AURA_PLAYWRIGHT_PATH`, `AURA_CHROME_PATH`, `AURA_TEST_URL`, and `AURA_TEST_OUTPUT`. They intercept backend requests and do not write live records. The admin fixture contains 300 cohorts, 3,000 students, 4,490 enrollment periods, and 12,000 lessons, with 1,500 enrollments in one cohort. Checks cover pagination, sorting, combined search/filter behavior, names and emails beyond the first page, preserved directory state, searchable selectors, keyboard focus restoration, correct row-action cohort/timezone, draft review and apply separation, scoped history, and mobile overflow. Screenshots are written to `/tmp/aura-cohort-admin` by default.

## Scaling boundary

This changes browsing and rendering, not the API contract: the course service still returns the full authorized snapshot. Tables bound the rendered rows, and the directory groups enrollments, plans, and sessions in linear passes. A substantially larger school may still need server-side search and pagination to reduce initial transfer size and memory. No backend migration or live data change is required for this overhaul.
