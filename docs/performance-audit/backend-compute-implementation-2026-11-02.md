# Compute reduction implementation — November 2, 2026

## Implemented behavior

| Previous behavior | Implemented behavior | Reason |
| --- | --- | --- |
| Student section changes reload the full student workspace and course snapshot. | Navigation reuses loaded data. Account changes, notification invalidations, reconnects, saves and explicit retries still reload. Deferred detail-code loading and widget transitions are preserved. | Avoid backend work for navigation between views of the same data. |
| Every visible minute timer and focus/visibility event invalidates all portal data. | Notification polling still runs each visible minute. Focus/visibility invalidates the workspace only after 30 seconds; unchanged polls invalidate it after five minutes. Relevant notification changes and visible reconnects still invalidate immediately. | Avoid repeated full-history and snapshot reads while retaining bounded freshness for changes without notifications. |
| Concurrent course/history consumers issue independent requests. | Pending requests share work only for the same access token. Settled results are not cached; each consumer receives a clone. Mutations detach pending reads before and after the write, including failed/uncertain writes. | Avoid duplicate calls without sharing across accounts/sessions or reusing pre-save data after a write. |

Five-minute fallback freshness is a deliberate change from the previous one-minute full refresh. With a continuously visible idle portal and unchanged notifications, periodic full-workspace refreshes fall from 60/hour to 12/hour, excluding initial load, focus, reconnect, writes and notification events. This is a cadence calculation, not a measured production CPU or latency improvement. The notification requests themselves continue every minute. Returning to a visible portal after 30 seconds refreshes it sooner.

The pending-read key uses the current access token only in memory, solely to separate requests; it does not authorize access or persist/log credentials. Supabase and the backend continue to validate the request. Existing staff homework mutation-revision and course cancellation reconciliation remain in place.

Homework storage, row-level security, data formats and full-history semantics are unchanged. No UI text or animation behavior was changed. Push delivery is outside this implementation.

## Deployment status

- **Frontend:** implemented and committed for the next website release. No frontend publication or Git push was performed; concurrent unrelated glass changes were excluded from these commits. Production frontend savings are not yet measured.

## Verification

- Full unit suite: **576 tests passed**, including session-key isolation, token changes, concurrent-read sharing, rejected-read retry, post-write invalidation, old-response completion, focus freshness and five-minute fallback.
- Production `npm run build` passed. Final changed-source ESLint has **zero errors**, with the existing `react-refresh/only-export-components` warning in NotificationProvider.
- Intercepted student browser scenario passed: repeated navigation reused the course snapshot/homework and reconnect caused a fresh load.
- Intercepted **teacher and administrator** browser scenarios passed: independent pending homework, complete 503-row fixture history, navigation reuse, fresh-focus suppression, stale-focus refresh, independent retry, initial/refresh errors, late-response mark preservation, cancellation reconciliation, mobile width and Russian pending state. Test fixtures explicitly seed English on the application origin; loading/retry selectors were aligned to the existing WidgetBoundary controls. These are synthetic browser/backend tests, not every-screen live checks.
- `git diff --check` passed for the task changes.

## Verification commands

```sh
npm test
npm run build
npm run typecheck
node --experimental-strip-types --test src/lib/in-flight-read.test.ts src/lib/portal-freshness.test.ts src/lib/refresh-queue.test.ts
# With AURA_PLAYWRIGHT_PATH set to the installed Playwright package, against local Vite:
AURA_TEST_URL=http://127.0.0.1:8083 node --experimental-strip-types scripts/test-learning-portals.mjs --student-loading
AURA_TEST_URL=http://127.0.0.1:8083 node --experimental-strip-types scripts/test-learning-portals.mjs --staff-loading
```
