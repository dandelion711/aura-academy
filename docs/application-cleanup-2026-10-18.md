# Application cleanup — 2026-10-18

This report records the first pass. See the [second cleanup report](application-cleanup-round-2-2026-10-18.md) for the later tool installation, deduplication, and lint improvements.

The cleanup removes verified unused application code, duplicated source assets, obsolete frontend helpers, and dependency overhead. It also separates staff and student homework dependencies and strengthens the developer checks. No production data, migrations, deployed functions, or deployments were changed.

## Measured results

| Before                                                                                         | After                                                                                                                                    | Why                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Main stylesheet: 154.82 kB (27.67 kB gzip)                                                     | 122.22 kB (23.01 kB gzip)                                                                                                                | Removing unused component classes and sidebar tokens reduces shared CSS by 21.1% (16.8% gzip).                                                                                                   |
| Staff homework imported student history and charts through one 637.98 kB shared homework chunk | Staff tracker and student history have separate source modules; the built staff dependency graph does not import the student chart chunk | Staff users avoid loading the student homework/attendance chart implementation. Chunk boundaries changed, so these individual chunk sizes are not a total-route transfer measurement.            |
| 32 unused source modules                                                                       | Removed                                                                                                                                  | Less dead code to navigate, lint, and maintain.                                                                                                                                                  |
| Six unreferenced image originals                                                               | Removed: 2,117,751 bytes                                                                                                                 | The images had no code, script, CSS, or documentation references. Active responsive WebP images and PWA icons remain. This is repository space saved, not a claim about prior browser downloads. |
| 28 unused direct dependencies                                                                  | Removed, pruning 50 package entries from the npm lockfile                                                                                | Reduces install and dependency-maintenance overhead. Existing npm package versions were preserved.                                                                                               |
| npm and Bun resolved different application/tooling versions                                    | Bun lock migrated from the cleaned npm lock, then checked with frozen resolution                                                         | Both deployment paths use matching versions.                                                                                                                                                     |
| A long manual unit-test file list                                                              | Automatic TypeScript test discovery                                                                                                      | Includes the previously omitted in-app-browser and student-login-link unit files, and future matching tests.                                                                                     |

## Every source and configuration change

| File                                                | Short description                                                                                                                                                                                                                   |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `package.json`                                      | Removed the 28 dependencies listed below; moved four build-only dependencies to devDependencies; declared the already-used esbuild test tool; added `npm run typecheck`; replaced the manual default test list with file discovery. |
| `package-lock.json`                                 | Regenerated against the cleaned manifest; removed 50 package entries without upgrading any existing locked versions.                                                                                                                |
| `bun.lock`                                          | Regenerated from package-lock.json to remove unused dependencies and eliminate prior npm/Bun version drift.                                                                                                                         |
| `deno.lock`                                         | Removed the root lockfile: it was a stale snapshot of frontend npm dependencies, with no root Deno config or script consuming it. Function-local Deno locks remain.                                                                 |
| `.gitignore`                                        | Ignores only the root `/deno.lock` so incidental Deno invocations do not recreate the frontend snapshot; nested function locks remain tracked.                                                                                      |
| `tsconfig.json`                                     | Enables `noUnusedLocals` and `noUnusedParameters` to prevent unused imports and local code from accumulating.                                                                                                                       |
| `README.md`                                         | Uses reproducible `npm ci` setup; documents typecheck, unit and isolated database checks, lockfile responsibilities, and this report.                                                                                               |
| `scripts/test-learning-portals.mjs`                 | Scopes the schedule click to the interactive Up next button, avoiding a duplicate text match in its decorative preview.                                                                                                             |
| `src/routes/__root.tsx`                             | Removes the inherited `twitter:site=@Lovable` attribution from the application's social metadata.                                                                                                                                   |
| `src/styles.css`                                    | Removes 27 unused starter-sidebar theme variable declarations; active portal-sidebar layout and styling remain.                                                                                                                     |
| `src/components/certificates/CertificatePortal.tsx` | Removes the unused `components` domain import.                                                                                                                                                                                      |
| `src/components/portal/CohortWorkspace.tsx`         | Removes unused CalendarDays and Clock3 icon imports.                                                                                                                                                                                |
| `src/components/portal/CoursePlatform.tsx`          | Removes the unused Users icon import.                                                                                                                                                                                               |
| `src/components/portal/StaffPortal.tsx`             | Removes the unused Metric component, unused icons, dropdown and expandable-section imports, redundant Overview teachers prop, and unused assignment destructuring.                                                                  |
| `src/components/portal/StudentPortal.tsx`           | Imports history from its dedicated module; removes unused PortalErrorMessage/useMemo imports and the unused top-level translation-hook call.                                                                                        |
| `src/components/portal/TimetableSummary.tsx`        | Removes the unused recurrenceLabel binding from TimetablePeriod.                                                                                                                                                                    |
| `src/components/portal/HomeworkTracker.tsx`         | Keeps staff editing code here; moves student history and shared helpers into the files below, removing the staff module's chart import.                                                                                             |
| `src/components/portal/StudentHomeworkHistory.tsx`  | New dedicated home for the existing student history/calendar/chart component, preserving its rendered behavior and copy.                                                                                                            |
| `src/components/portal/homework-shared.ts`          | New shared module for existing homework statuses and lesson-date formatting, avoiding duplication between the two views.                                                                                                            |
| `src/components/portal/HomeworkPanel.tsx`           | New shared home for the existing small homework panel component; separate from helper exports for React Fast Refresh.                                                                                                               |
| `src/lib/course-platform/domain.ts`                 | Marks the unused issues clock argument as `_now`, preserving its call signature while passing unused-parameter checks.                                                                                                              |
| `src/lib/portal-api.ts`                             | Removes the unused isMissingSchema import.                                                                                                                                                                                          |
| `src/lib/portal-data.ts`                            | Removes the unused schedule-label chain (formatScheduleSlots/classScheduleLabel) and abandoned hard-coded attendanceHistory sample array. Active preview datasets remain.                                                           |
| `src/lib/portal-workflows.ts`                       | Removes the unused free-text parseManualPrice helper; current structured pricing and formatting remain.                                                                                                                             |
| `src/lib/schedule-api.ts`                           | Removes the unused previewLessonCancellation/cancelLessonWithMakeup wrappers. Current previewLessonChange/saveLessonChange helpers and the still-used CancellationPreview type remain; backend RPCs are unchanged.                  |
| `docs/application-cleanup-2026-10-18.md`            | Adds this complete change inventory, measurements, validation, and remaining findings.                                                                                                                                              |

### Unused variants removed from active UI modules

These 24 variants had no application or script callers. Pruning them leaves the active behavior intact.

| File                                  | Removed declarations                                                                                                                                                                                                    |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/components/ui/accordion.tsx`     | `AccordionContent`                                                                                                                                                                                                      |
| `src/components/ui/chart.tsx`         | `ChartLegend`, `ChartLegendContent`                                                                                                                                                                                     |
| `src/components/ui/command.tsx`       | `CommandDialog`, `CommandShortcut`, `CommandSeparator`                                                                                                                                                                  |
| `src/components/ui/dialog.tsx`        | `DialogClose`, `DialogFooter`                                                                                                                                                                                           |
| `src/components/ui/dropdown-menu.tsx` | `DropdownMenuCheckboxItem`, `DropdownMenuRadioItem`, `DropdownMenuShortcut`, `DropdownMenuGroup`, `DropdownMenuPortal`, `DropdownMenuSub`, `DropdownMenuSubContent`, `DropdownMenuSubTrigger`, `DropdownMenuRadioGroup` |
| `src/components/ui/popover.tsx`       | `PopoverAnchor`                                                                                                                                                                                                         |
| `src/components/ui/select.tsx`        | `SelectGroup`, `SelectLabel`, `SelectSeparator`                                                                                                                                                                         |
| `src/components/ui/sheet.tsx`         | `SheetClose`, `SheetFooter`, `SheetDescription`                                                                                                                                                                         |

### Entire unused modules removed

An import-graph trace from routes, router, build files, and scripts was cross-checked with Knip. Scripts referenced from docs or HTML and independently deployed Edge Function entry points were preserved.

| Deleted file                            | Short description                                        |
| --------------------------------------- | -------------------------------------------------------- |
| `src/components/ui/alert.tsx`           | Unused alert wrapper.                                    |
| `src/components/ui/aspect-ratio.tsx`    | Unused aspect-ratio wrapper.                             |
| `src/components/ui/avatar.tsx`          | Unused avatar wrapper.                                   |
| `src/components/ui/badge.tsx`           | Unused badge wrapper.                                    |
| `src/components/ui/breadcrumb.tsx`      | Unused breadcrumb UI.                                    |
| `src/components/ui/calendar.tsx`        | Unused date-picker UI.                                   |
| `src/components/ui/card.tsx`            | Unused card wrappers.                                    |
| `src/components/ui/carousel.tsx`        | Unused carousel UI.                                      |
| `src/components/ui/checkbox.tsx`        | Unused checkbox wrapper.                                 |
| `src/components/ui/context-menu.tsx`    | Unused context-menu UI.                                  |
| `src/components/ui/drawer.tsx`          | Unused drawer UI.                                        |
| `src/components/ui/form.tsx`            | Unused React Hook Form wrappers.                         |
| `src/components/ui/hover-card.tsx`      | Unused hover-card UI.                                    |
| `src/components/ui/input-otp.tsx`       | Unused OTP UI.                                           |
| `src/components/ui/menubar.tsx`         | Unused menubar UI.                                       |
| `src/components/ui/navigation-menu.tsx` | Unused navigation-menu UI.                               |
| `src/components/ui/pagination.tsx`      | Unused pagination UI (active data pagination remains).   |
| `src/components/ui/progress.tsx`        | Unused progress UI.                                      |
| `src/components/ui/radio-group.tsx`     | Unused radio-group UI.                                   |
| `src/components/ui/resizable.tsx`       | Unused resizable-panel UI.                               |
| `src/components/ui/scroll-area.tsx`     | Unused scroll-area UI.                                   |
| `src/components/ui/separator.tsx`       | Unused separator wrapper.                                |
| `src/components/ui/sidebar.tsx`         | Unused starter sidebar (the active PortalShell remains). |
| `src/components/ui/skeleton.tsx`        | Unused skeleton wrapper.                                 |
| `src/components/ui/slider.tsx`          | Unused slider UI.                                        |
| `src/components/ui/switch.tsx`          | Unused switch UI.                                        |
| `src/components/ui/table.tsx`           | Unused table wrappers.                                   |
| `src/components/ui/tabs.tsx`            | Unused tabs wrapper.                                     |
| `src/components/ui/toggle-group.tsx`    | Unused toggle-group UI.                                  |
| `src/components/ui/toggle.tsx`          | Unused toggle wrapper.                                   |
| `src/components/ui/tooltip.tsx`         | Unused tooltip wrapper.                                  |
| `src/hooks/use-mobile.tsx`              | Hook used only by the removed starter sidebar.           |

### Unreferenced image files removed

| Deleted file                            | Short description                                                             |
| --------------------------------------- | ----------------------------------------------------------------------------- |
| `src/assets/aura-mascot-touch-icon.png` | Unreferenced source icon; installed-app icons remain in public/pwa.           |
| `src/assets/aura-university-logo.png`   | Unreferenced full-size original; active responsive WebP logo variants remain. |
| `src/assets/hero-student.jpg`           | Unused marketing photo.                                                       |
| `src/assets/mascot-home-screen.png`     | Unreferenced original; active responsive WebP mascot variants remain.         |
| `src/assets/mascot-lean-greet.png`      | Unreferenced original; active responsive WebP greeting variants remain.       |
| `src/assets/method-desk.jpg`            | Unused marketing photo.                                                       |

### Dependency inventory

Removed direct dependencies (some may remain transitively if required by an active package):

- `@hookform/resolvers`
- `@khmyznikov/pwa-install`
- `@radix-ui/react-aspect-ratio`
- `@radix-ui/react-avatar`
- `@radix-ui/react-checkbox`
- `@radix-ui/react-context-menu`
- `@radix-ui/react-hover-card`
- `@radix-ui/react-menubar`
- `@radix-ui/react-navigation-menu`
- `@radix-ui/react-progress`
- `@radix-ui/react-radio-group`
- `@radix-ui/react-scroll-area`
- `@radix-ui/react-separator`
- `@radix-ui/react-slider`
- `@radix-ui/react-switch`
- `@radix-ui/react-tabs`
- `@radix-ui/react-toggle`
- `@radix-ui/react-toggle-group`
- `@radix-ui/react-tooltip`
- `@tanstack/react-query`
- `@tanstack/router-plugin`
- `date-fns`
- `embla-carousel-react`
- `input-otp`
- `react-day-picker`
- `react-hook-form`
- `react-resizable-panels`
- `vaul`

Build-only dependencies moved to devDependencies: `@cloudflare/vite-plugin`, `@tailwindcss/vite`, `tailwindcss`, `vite-tsconfig-paths`.

Added devDependency: `esbuild@^0.25.12`, already imported by the existing push test scripts but previously available only through transitive installation.

## Validation

| Check                                          | Result                                                                                                                                                    |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci --ignore-scripts --no-audit --no-fund` | Passed; the cleaned npm lock installs reproducibly.                                                                                                       |
| Bun 1.2.15 frozen lockfile resolution          | Passed; all direct npm/Bun dependency versions also matched in an explicit comparison.                                                                    |
| `npm run typecheck`                            | Passed with unused-local and unused-parameter checks enabled.                                                                                             |
| `npm test`                                     | 508 tests passed.                                                                                                                                         |
| Same discovered test suite on Node 22          | 508 tests passed, including quoted glob discovery.                                                                                                        |
| `npm run test:lighthouse`                      | 12 tests passed.                                                                                                                                          |
| Existing web-push client and endpoint tests    | 21 tests passed.                                                                                                                                          |
| `npm run test:db`                              | 866 SQL assertions passed against isolated local PGlite.                                                                                                  |
| `npm run build`                                | Passed for Cloudflare; shared CSS measured at 122.22 kB / 23.01 kB gzip.                                                                                  |
| `npm run build:yandex`                         | Passed for the standalone Nitro/Node deployment.                                                                                                          |
| `scripts/test-learning-portals.mjs`            | Passed student and teacher overview, teaching pages, finances, homework, and mobile layouts using intercepted synthetic backend data.                     |
| `scripts/test-cohort-features-browser.mjs`     | Passed admin, teacher, and student feature combinations, assessments, weights, issuance readiness, visibility, and mobile layouts.                        |
| Knip follow-up scan                            | No unused application modules or direct dependencies reported; remaining file findings are independently deployed functions or documented manual scripts. |
| `git diff --check`                             | Passed.                                                                                                                                                   |
| `npm run lint`                                 | Still fails on the 358 pre-existing errors described below; no additional error count.                                                                    |

Browser validation used synthetic responses and local builds, not production accounts. The first browser run was disrupted by the pre-existing lockfile version drift during its validation install; after a clean npm install and lockfile alignment, it exposed the ambiguous schedule selector listed above. The final rerun passes.

## Findings retained for compatibility or separate work

- The full lint command had 358 errors before cleanup and still has 358 afterward, largely Prettier formatting plus existing explicit-any/prefer-const issues. Warnings dropped from 12 to 7. This cleanup does not claim a clean repository-wide lint run.
- Some installed tools still bring deprecated transitive packages such as inflight, older glob/rimraf, and uuid. Replacing their parent tooling requires a separate compatibility change; forcing nested upgrades was avoided.
- Historical migration files, upgrade fixtures, compatibility code with real callers, active demo data, font subsets and licenses, deployment adapters, and documented manual test/benchmark tools remain. Age or a lack of frontend imports does not establish that these files are unused.
- Generic static analysis still reports deployed Edge Functions and manually invoked scripts as unused files, and reports internally used exported helpers as unused exports. Those results were manually checked instead of automatically deleted.
