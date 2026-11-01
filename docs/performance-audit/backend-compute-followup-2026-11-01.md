# Backend compute follow-up — November 1, 2026

## Answers

1. **1,440 exam-cleanup calls/day is not large for our current allowance.** The connected organization is on Free. This cadence consumes 43,200 calls per 30 days, or 8.64% of the documented 500,000 monthly invocation allowance. It is idle overhead worth removing when convenient, not a demonstrated cost emergency. Conditional server-side dispatch is feasible; browser-only on-demand cleanup would weaken reliability.
2. **Homework storage does not currently need a rework.** The complete current history runs in a median 86.7 ms for the sampled admin and 134.9 ms for the sampled teacher. Existing indexes and statement-scoped permission caching are working. Avoiding unnecessary refreshes is the smaller first intervention; it reduces repeated work but is not proven to eliminate occasional slow requests.
3. **The October 29 burst was mostly successful traffic from regular accounts.** A student and an admin account contributed 811 of 884 POSTs. Audit accounts contributed 27. The slowest request used 69 ms of function CPU; sequential downstream calls accounted for about 10 seconds of its 10.714-second elapsed time.

No application, scheduler, database schema, billing setting or deployment was changed. Only this investigation report and a correction to the earlier report were written. Recommendations below are not implemented fixes.

## Exam cleanup: scale and a safe on-demand design

The organization metadata returned `plan: free`, `tier: tier_free`. Supabase documents 500,000 monthly Edge Function invocations on Free; OPTIONS preflights do not count toward billing. [Current invocation accounting](https://supabase.com/docs/guides/platform/manage-your-usage/edge-function-invocations).

At a constant cadence:

| Background worker | Calls/day | Calls/30 days | Share of documented Free allowance |
| --- | ---: | ---: | ---: |
| Exam media cleanup | 1,440 | 43,200 | 8.64% |
| Push delivery | 1,440 | 43,200 | 8.64% |
| Combined | 2,880 | 86,400 | 17.28% |

This is a projection of these two schedules, not total organization usage or a billing-cycle forecast. Actual usage may include other projects and traffic. Exam cleanup recorded approximately 94 seconds of function CPU in the earlier complete day. No dollar savings are established.

**Feasible design:** keep the cheap database minute tick and existing database expiry/retention job, but only issue the media HTTP request when an exam is open or cleanup is pending. The existing job command can retain its private configuration and authentication and add this condition:

```sql
where exists (
  select 1 from private.live_exams
  where cleanup_pending or payload->>'status' = 'open'
)
```

This is a proposed condition for the existing `SELECT net.http_post(...) FROM private.exam_job_config`; it was not executed as a scheduler change. A read-only evaluation returned false with zero stored exams. Under this design an empty system would produce zero scheduled media-function calls while the lightweight SQL tick remains. Supabase supports SQL snippets and HTTP calls in cron jobs. [Cron documentation](https://supabase.com/docs/guides/cron).

Keep reconciliation running during open exams: account/membership changes must remove disallowed participants even without an explicit end action. Keep pending cleanup retrying when the provider fails. Keep server-side expiry when all browser tabs are closed. An optional immediate kick on closure can improve responsiveness, but should not replace the durable cleanup state and retry tick. Skipping closed rooms without `cleanup_pending` is already consistent with the handler's queue contract.

Before implementing/deploying, verify empty/scheduled-only exams suppress dispatch, open rooms still reconcile each minute, overdue rooms dispatch regardless of expiry/media job ordering, closure without a browser still cleans up, failed provider calls remain pending, and successful acknowledgement stops dispatch. No need to provision new infrastructure or dynamically create/delete cron jobs per exam.

Sources: `supabase/migrations/20261030035439_live_exam_backend.sql:91–109`, `supabase/migrations/20261030040732_live_exam_retention_guards.sql:8–14`, and `supabase/functions/exam-media/index.ts:52–90`. The October 30 backend-stage-two learning supersedes the earlier UI-only stage-one restriction.

## Homework: controlled read-only production checks

Checks around November 1, 15:51–15:57 Asia/Shanghai used the real `public.staff_homework_history()` RPC with an active admin and an active teacher's claims, `SET LOCAL ROLE authenticated`, a five-second timeout, and read-only transactions ending in rollback. No authentication tokens were minted and no user sessions were altered. Only timing, sizes and result hashes were returned; homework/student contents were not exported.

| Role sample | SQL execution samples | Median | Visible rows | Uncompressed JSON |
| --- | --- | ---: | ---: | ---: |
| Admin | 89.781 / 86.682 / 86.721 ms | 86.721 ms | 571 | 225,375 bytes |
| Teacher | 134.863 / 311.597 / 125.556 ms | 134.863 ms | 571 | 225,375 bytes |

All six function plans reported **zero shared disk reads** and **zero temporary writes**. The admin and teacher samples had matching ordered-result hashes for these two accounts. That does not imply every teacher can see the same rows or prove authorization for every role; no permissions were changed.

The homework relation including indexes/TOAST occupies **917,504 bytes** with about **608 live tuples** in table statistics. A separate plan of the teacher RPC's inner aggregate completed in **124.950 ms**, with existing primary-key/index lookups, a 108 kB in-memory sort, and cached permission InitPlans. There was no demonstrated missing homework index, large disk scan or spill. Row-level security and joins still do work, but this evidence does not justify denormalizing or moving the data.

The prior October 13/14 fixes are already live: a session-identifier index, one complete-history RPC replacing repeated pages, and statement-scoped lesson/cohort/subject permission helpers. They should be retained. Context7's current Supabase documentation confirms the existing statement-scoped `SELECT`/InitPlan approach; it applies only to row-independent results and must not turn row-dependent authorization into a constant. [RLS performance guidance](https://supabase.com/docs/guides/database/postgres/row-level-security#rls-performance-recommendations).

### Why users can still wait around a second

In the exact October 31 07:40 → November 1 07:40 UTC window, there were **eight** homework POSTs, all HTTP 200. Origin elapsed times were 1,057 / 612 / 923 / 877 / 806 / 1,174 / 2,863 / 988 ms: median **955.5 ms**, mean **1,162.5 ms**. These eight events differ from the earlier report's later rolling window of 11 requests.

Their upstream-service times were 347 / 239 / 256 / 159 / 101 / 403 / 2,467 / 269 ms. Excluding the one 2.467-second upstream outlier, the mean was **253.4 ms**. Upstream-service time includes PostgREST, pool/queue and database work; it is not pure SQL time. The difference between origin and upstream timing is about **632 ms on average** in this tiny sample. It identifies substantial non-SQL request overhead but does not isolate its exact cause or include the browser's entire journey.

The slow homework event at October 31 **22:22:15 Asia/Shanghai** occurred in a period with several course commits sending roughly **970–973 kB** of state, each taking **2.2–4.0 seconds** at the origin. A nearby course snapshot also took **4.023 seconds**. This is evidence of a broadly slow period during course activity, not proof that homework storage caused it or that a particular commit blocked the read. Historical lock/host CPU traces were not available.

### Smaller first fixes

- `NotificationProvider.tsx:118–127` routes the 60-second timer, focus and visibility events through `refreshPortal: true`, even if notification content is unchanged. `StaffPortal.tsx:1923–1951` then reloads the entire homework history on every `dataVersion` change. Separate notification polling from data invalidation, or use bounded freshness/version checks so freshness is preserved without every timer forcing all reads. Do not simply remove periodic/focus refresh: grades, permissions or coursework can change without a notification.
- Deduplicate concurrent history requests and retain the loaded register during refresh. A cache must be scoped to the signed-in identity, cleared on account changes, and invalidated by saves; stale data must not undo a mark or retain lost access. The current mutation-revision protections must stay.
- If history eventually becomes large, a scoped/date-window read with a separate summary and explicit complete-history access is a future option. At 571 rows / 225 kB, changing storage now is disproportionate to the measured SQL work.

These changes reduce request volume and repeated waiting. They have not been implemented or measured as a latency fix. Do not promise that reducing refreshes fixes the first load or the intermittent 2.467-second upstream outlier.

## Traffic burst: corrected accounting and attribution

Window: October 29 15:40 → October 30 15:40 Asia/Shanghai (`2026-10-29T07:40:00Z` → `2026-10-30T07:40:00Z`). Method-level inspection splits the original **933 requests** into:

- **883 successful POSTs**, **one POST returning 400**, and **49 OPTIONS preflights**.
- **870 successful POSTs** had a 17-byte body, matching the frontend's serialized `{"action":"load"}`. This is strong evidence of load traffic, but body length alone cannot prove the action.
- Two regular accounts contributed **811 POSTs**: a student account, **439**, and an admin account, **372**, mostly reporting desktop Safari and some mobile Safari. User-agent strings are not proof of physical devices or a human rather than automation.
- A regular teacher contributed **41 POSTs**, including the single 400. Another regular student contributed five. Three currently audit-tagged accounts contributed **27 POSTs** combined. Current account roles/tags were matched to hashed log actors; the historical metadata state was not separately retained. Names, account UUIDs, session identifiers and IP addresses are omitted here.

The peak hour, October 29 **16:00–17:00 Asia/Shanghai**, had **155 student POSTs + 62 admin POSTs + five OPTIONS**. Thus it had two signed-in accounts, not three; the empty OPTIONS actor inflated the original distinct count. The original report is corrected. Maximum minute volume was **21 requests**, not hundreds per second. The successful responses and small automation share do not support a failed-request retry storm or an audit run as the primary source. They do not prove which browser action generated each request.

### The 10.714-second request, traced

At October 29 **16:51:13 Asia/Shanghai**, an admin request with a 17-byte body returned HTTP 200 with about 120 kB of response. Its function execution ID linked to a shutdown record reporting just **69 ms CPU**. Its normalized request ID matched outgoing gateway `trace_id` values, producing this ordered downstream chain:

| Sequential service request | Origin elapsed | Upstream-service elapsed |
| --- | ---: | ---: |
| Auth user verification | 1,425 ms | 1,208 ms |
| Caller profile validation | 1,603 ms | 1,270 ms |
| Course-platform snapshot | 4,629 ms | 3,273 ms |
| People/profile directory | 1,479 ms | 1,255 ms |
| Identity mapping RPC | 308 ms | 279 ms |
| Lesson/meeting batch 1 | 351 ms | 287 ms |
| Lesson/meeting batch 2 | 251 ms | 211 ms |

Summed downstream origin elapsed: **10,046 ms**, roughly **94%** of the 10,714 ms function elapsed time. This is one observed request, not an average. The timestamps and local handler agree that these calls execute sequentially. The snapshot was the largest stage; broad slowness also affected auth and profiles. Database CPU versus queueing within upstream-service time cannot be separated from these logs. This was a slow request, not a 10-second function CPU computation.

### Code paths that can amplify normal use

- `StudentPortal.tsx:439–455` includes `active` in the full workspace-loading effect. Every student section change reloads both `loadStudentData()` and `loadCourses()`, although already loaded data supplies those sections. This is a concrete avoidable-read path, analogous to the earlier staff-navigation fix.
- `NotificationProvider.tsx:118–127` forces global refresh on every visible minute tick and on focus/visibility/reconnect. Its 150 ms refresh queue merges simultaneous events and events during a pending request, but has no longer freshness window; separate completed focus cycles can still trigger new loads.
- `course-platform/api.ts:34–71` shares session recovery, not ordinary concurrent course loads. Multiple consumers can send duplicate loads. `CoursePlatform` and `TeacherCohorts` also load on mount.
- `course-platform/index.ts:104–154` loads people, identities and then 200-lesson batches in sequence. After authorization and safe scope are determined, independent people/identity reads and bounded lesson batches could overlap. That alone would not eliminate the slow 4.629-second snapshot stage.

Best first implementation: reuse student workspace data for navigation, coalesce same-account concurrent loads, and refine refresh invalidation while retaining live updates and access changes. Instrument per-action and per-stage durations without personal contents to distinguish user interaction, focus refresh and explicit writes in future. Logs today do not record frontend navigation/focus events, so attributing all 811 account requests to one of these triggers would overstate the evidence.

## Validation and remaining scope

Production work was read-only: metadata/log queries, six timed authenticated function reads, two count/hash/size reads, one inner query plan and relation-size/dispatch-predicate checks. No mutation-based benchmark fixtures, load generation, schema changes or user-facing copy changes were performed. Tests are not claimed for recommendations that were not implemented.

Cloudflare, LiveKit billing and host CPU/queue history remain outside the available evidence. This follow-up answers the relative invocation scale, tests the homework storage hypothesis and substantially narrows the traffic burst; it does not certify end-to-end portal performance or cross-provider costs.
