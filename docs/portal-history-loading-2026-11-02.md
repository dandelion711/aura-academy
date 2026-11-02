# Portal history loading

The portal now treats finished/archived cohort detail as eligible for deferred loading. This is a read policy, not permanent deletion or financial cancellation.

Previously the full course snapshot and separate learning loaders transferred historical data at startup, even when the overview hid it. Startup now requests the current scope. Small authorized cohort names, subject/member headers and teacher IDs remain discoverable; deferredCourseIds identifies historical payloads omitted from that response.

The startup projection excludes historical plans, lessons/attendance, tuition agreements, obligations, receipts, teacher rates and earnings. Audit commands, saved command drafts and legacy delivery outbox records are also omitted from the initial snapshot. Active-cohort wallet totals are computed from the complete authoritative ledger before filtering; old payments continue funding the shared wallet correctly. Mixed-cohort receipts are never partially rewritten.

SQL-backed homework, reports, scores and announcements have server-side scope filters. Assessment and certificate detail does not load in the student overview. A compact invoker directory retains names from old reports/certificates as well as readable class memberships. Global/shared profiles, definitions and account/access records retain their existing ownership and permissions. Private recovery batches, calendar metadata and other operational tables that were not portal startup sources remain unchanged.

Student Performance requests the selected cohort. Opening current performance keeps other finished/archived detail deferred; selecting an old cohort retrieves its lessons, homework, published reports, assessments and certificate links. The new assessment wrapper reuses existing student/staff assessment APIs, preserving teacher-evaluation locks. Deep links request the same scope, and a failed fetch shows the existing retry UI instead of presenting unloaded scores as zero.

Attendance, homework, billing and announcement histories load when their workflows are opened. Staff cohort, roster, finance and learning workspaces request authorized history when opened; full existing APIs remain available. These aggregate workspaces can load multiple historical cohorts together. Staff student previews retain staff authentication and the existing student projection. No access is inferred from browser claims or an unfiltered course ID.

The development checkout scopes its optional exam overview to current sessions without diagnostic logs. The production release preserves the existing exclusion of the exam interface; its optional SQL read wrapper is installed only when the exam backend already exists. The notification bell requests unread actionable entries; previous notifications remain in the full inbox. Historical file bytes continue to load through their existing links when opened, not as new eager downloads.

The canonical snapshot remains complete on the backend for permissions, financial calculations, preview/apply and command idempotency. This change reduces browser startup payloads; it does not claim to eliminate every server-side scan of historical finance data.

## Verification

- 349 course/certificate/performance/preview tests passed; ten real Edge-handler tests passed, including role-specific full-history equivalence and full-wallet current totals.
- The isolated PostgreSQL test exercises the real migration queries: scope selection, source RLS, active-account checks, assessment locks and anonymous rejection.
- Intercepted Chromium checks pass for student desktop and 390px, teacher/admin startup and historical cohort discovery. Student checks select a finished cohort, load its scores/report/certificate, retry a simulated 503 and reload its direct link. These are targeted screens, not certification of every workflow or a physical phone.
- The Yandex production build passes. The production release passes full TypeScript checking. The development checkout still has its two pre-existing unpublished exam errors (missing maxBitrate and unused VideoOff). Touched-source lint has no errors and the existing NotificationProvider Fast Refresh warning.
- Supabase migration 20261102034746 and course-platform version 37 are active with JWT verification preserved. Actual enrolled-student/assigned-teacher read-only checks retain the finished cohort directory, assessment and 35 lessons; the teacher homework response contains zero finished rows in current scope and all 35 in history scope. Security-advisor counts are unchanged.

Source entry points: src/lib/course-platform/read-scope.ts; supabase/functions/course-platform/index.ts; src/lib/portal-api.ts; src/components/portal/StudentPortal.tsx; src/components/portal/StaffPortal.tsx; supabase/migrations/20261102034746_portal_history_read_scope.sql.

## Production rollout

Release f563712 was pushed to the production branch and verified at https://aura-academy.uk/build-info.json. The live frontend passed the new intercepted history browser scenarios for student desktop/390px and teacher/admin views. The production release also passes full TypeScript, 362 tests, 41 read-only security checks, and 868 database assertions across 28 SQL test files. The existing broad performance browser suite passes after updating its read endpoint, full-certificate fixture and current UI selectors. A separate older cohort-feature browser test stops on its certificate-progress Performance label assertion; that suite is not reported as passing.
