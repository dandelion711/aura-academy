# Compute reduction implementation — November 2, 2026

## Implemented behavior

| Previous behavior | Implemented behavior | Reason |
| --- | --- | --- |
| Student section changes reload the full student workspace and course snapshot. | Navigation reuses loaded data. Account changes, notification invalidations, reconnects, saves and explicit retries still reload. Deferred detail-code loading and widget transitions are preserved. | Avoid backend work for navigation between views of the same data. |
| Every visible minute timer and focus/visibility event invalidates all portal data. | Notification polling still runs each visible minute. Focus/visibility invalidates the workspace only after 30 seconds; unchanged polls invalidate it after five minutes. Relevant notification changes and visible reconnects still invalidate immediately. | Avoid repeated full-history and snapshot reads while retaining bounded freshness for changes without notifications. |
| Concurrent course/history consumers issue independent requests. | Pending requests share work only for the same access token. Settled results are not cached; each consumer receives a clone. Mutations detach pending reads before and after the write, including failed/uncertain writes. | Avoid duplicate calls without sharing across accounts/sessions or reusing pre-save data after a write. |
| Exam media maintenance invokes a function every minute even when idle. | The existing SQL tick invokes it only if an exam is open or cleanup is pending. Expiry, minute reconciliation during open exams, private job authentication and retries remain. | Stop empty media function invocations without depending on an open browser. |

Five-minute fallback freshness is a deliberate change from the previous one-minute full refresh. With a continuously visible idle portal and unchanged notifications, periodic full-workspace refreshes fall from 60/hour to 12/hour, excluding initial load, focus, reconnect, writes and notification events. This is a cadence calculation, not a measured production CPU or latency improvement. The notification requests themselves continue every minute. Returning to a visible portal after 30 seconds refreshes it sooner.

The pending-read key uses the current access token only in memory, solely to separate requests; it does not authorize access or persist/log credentials. Supabase and the backend continue to validate the request. Existing staff homework mutation-revision and course cancellation reconciliation remain in place.

Homework storage, row-level security, data formats and full-history semantics are unchanged. No UI text or animation behavior was changed. Push delivery and the five-second exam-list polling behavior are outside this implementation.

## Deployment status

- **Live:** conditional exam-media dispatch migration `20261102031914_gate_idle_exam_media_cleanup`, applied November 2 around 11:19 Asia/Shanghai. The CLI-created local migration was aligned to the version assigned by the hosted migration tool.
- **Verified live:** both expiry and media jobs remain active on `* * * * *`. At 11:20, media dispatch succeeded with **0 rows** while expiry succeeded with **1 row**. The exam table was empty and there was no queued media HTTP request. This verifies the idle path, not real provider removal during an exam.
- **Frontend:** implemented and committed for the next website release. No frontend publication or Git push was performed; concurrent unrelated glass changes were excluded from these commits. Production frontend savings are not yet measured.

## Verification

- Full unit suite: **576 tests passed**, including session-key isolation, token changes, concurrent-read sharing, rejected-read retry, post-write invalidation, old-response completion, focus freshness and five-minute fallback.
- Production `npm run build` passed. Final changed-source ESLint has **zero errors**, with the existing `react-refresh/only-export-components` warning in NotificationProvider.
- Intercepted student browser scenario passed: repeated navigation reused the course snapshot/homework and reconnect caused a fresh load.
- Intercepted **teacher and administrator** browser scenarios passed: independent pending homework, complete 503-row fixture history, navigation reuse, fresh-focus suppression, stale-focus refresh, independent retry, initial/refresh errors, late-response mark preservation, cancellation reconciliation, mobile width and Russian pending state. Test fixtures explicitly seed English on the application origin; loading/retry selectors were aligned to the existing WidgetBoundary controls. These are synthetic browser/backend tests, not every-screen live checks.
- `scripts/test-exam-cleanup-dispatch.mjs` passed against the actual migration command using recording cron/pg_net shims: empty/scheduled suppression, open exams, either expiry order, pending retry, acknowledgement, multi-room batching, private job header, unchanged expiry and cadence, repeat migration application. No live fixture exams or provider calls were generated.
- Performance advisors before/after the scheduler change retained the same three unindexed-FK INFO findings and nine unused-index INFO findings. No indexes were added or removed.
- `git diff --check` passed for the task changes.

Known validation limits:

- Full TypeScript checking is blocked by existing exam UI errors: missing `maxBitrate` in `ExamMedia.tsx:131` and unused `VideoOff` in `StudentExamSetup.tsx:11`. These files were not changed by this task. The production build succeeds, but that is not a passing full type check.
- The existing isolated SQL runner stops at the October 30 exam migration because its bootstrap has no `cron` schema. The dedicated migration test supplies recording platform shims; the legacy homework SQL suite could not be rerun through that runner.
- Trail check reported lexical overlaps with earlier UI, stage-one and measurement learnings, including warnings that this implementation preserves. Commit messages explain the scope: stage two is already authorized; there is no new media provisioning or authorization change; minute reconciliation stays active; deferred student navigation is preserved; unrelated glass edits are excluded.

## Verification commands

```sh
npm test
npm run build
npm run typecheck
node scripts/test-exam-cleanup-dispatch.mjs
node --experimental-strip-types --test src/lib/in-flight-read.test.ts src/lib/portal-freshness.test.ts src/lib/refresh-queue.test.ts
# With AURA_PLAYWRIGHT_PATH set to the installed Playwright package, against local Vite:
AURA_TEST_URL=http://127.0.0.1:8083 node --experimental-strip-types scripts/test-learning-portals.mjs --student-loading
AURA_TEST_URL=http://127.0.0.1:8083 node --experimental-strip-types scripts/test-learning-portals.mjs --staff-loading
```
