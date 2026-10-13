# Cohort setup autosave and recovery

Cohort creation saves incomplete form data to `public.cohort_setup_drafts` as the user edits. Writes are serialized and edits arriving during a request are coalesced into the latest snapshot. Moving forward or preparing the review waits for a confirmed server save. These setup drafts do not publish a cohort, create lessons, or alter billing.

Opening **New cohort** loads only the signed-in account's saved setups. Users can resume the saved step, discard a selected setup, or start another cohort while retaining earlier drafts. **Save & leave setup** confirms persistence before leaving. A resumed review requires a fresh preview and warning acknowledgement. Stable cohort and timetable identities and the original reviewed timestamp preserve safe retries across interruptions and midnight.

The form shows saving, saved, and failed states. Failed writes retain the latest edits in memory, offer a manual retry, and retry when connectivity returns or every ten seconds. Closing a page with unconfirmed changes invokes the browser's unsaved-changes prompt. Recovery restores the last confirmed server snapshot; a forced termination while offline can still lose edits that have not reached the server. Passwords, one-time links, and review tokens are excluded. An unfinished student's name and email are recoverable, and accounts already created remain in the directory.

## Account isolation and completion

Every row references its creator's Auth account. All client requests capture and check that account, and reads/deletes explicitly filter by owner. The save RPC also compares its owner parameter with the authenticated identity, so an account change between the client check and the request cannot transfer the draft.

RLS restricts SELECT, UPDATE, and DELETE to the owner, including when another user is an administrator. INSERT/UPDATE additionally require an active admin or teacher profile. Ownership and identity cannot be reassigned. Anonymous access is revoked. The save RPC uses SECURITY INVOKER and optimistic versions to reject stale edits from another session.

Private triggers prevent saving over an already created cohort and delete the matching setup draft in the cohort creation transaction. This cleanup happens even if the client loses the successful apply response. A rolled-back creation retains the draft. Per-cohort advisory locks serialize cleanup with in-flight autosaves.

## Deployment and verification

The local migration is `supabase/migrations/20261013095945_cohort_setup_drafts.sql`. It was applied to the configured Aura University project (`vwazzlonsewdakxmqirg`); the hosted migration version is `20261013101148`. The matching frontend is implemented locally and has not been published by this task.

Verification:

- Unit tests cover credential exclusion, incomplete forms, stable review recovery, serialized writes, failure recovery, and jsonb key reordering.
- Admin browser checks cover reload recovery, failed-save step gating, save-and-leave, review recovery, explicit discard, lost autosave/apply responses, and mobile layout.
- Teacher browser checks cover the five-step creation flow and idempotent apply retries with server draft storage intercepted.
- `supabase/tests/cohort_setup_drafts_test.sql`: 22 assertions covering ownership, permissions, versions, partial data, completion, rollback, and late saves.
- Hosted transaction verified owner save/recovery, denial of foreign SELECT/UPDATE/DELETE, and completion cleanup. All verification writes were rolled back.
- Security advisors reported no findings for the new draft table or functions. Existing project advisories are unchanged; see the [Supabase database linter](https://supabase.com/docs/guides/database/database-linter).

The feature's SQL suite and cohort-erasure regression suite passed with migrations through this feature. Concurrent PWA handoff work introduced an `auth.sessions` dependency beyond the isolated database runner's Auth shim, so the full database run initially stopped at that unrelated migration. TypeScript initially passed; a later full check reported only concurrent `pwa-handoff.test.ts` mock typing errors. See the latest test results when integrating all ongoing workspace changes.
