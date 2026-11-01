# Backend compute investigation — November 1, 2026

## Conclusion

No runaway Edge Function CPU consumption or 5xx storm was found in the inspected windows. There **is a confirmed increase in idle background work** following the October 30 exam deployment. Push delivery and exam cleanup account for 98.4% of function requests and 97.7% of recorded function CPU in the latest full 24-hour window. This is a waste-reduction opportunity, not evidence of a large bill.

The course endpoint also had a temporary traffic burst on October 29. Its slow responses deserve attention, although measured function CPU remained small. Database query history identifies expensive homework reads, but those cumulative numbers cannot establish a recent regression.

This was a read-only production investigation. No deployment, database configuration, scheduler, billing setting, or application behavior was changed. No synthetic traffic or load test was sent to production.

## Scope and measurement limits

- Live source: Aura University Supabase, Frankfurt; project `vwazzlonsewdakxmqirg`.
- Inspection around November 1, 15:42–15:48 Asia/Shanghai (07:42–07:48 UTC).
- Primary fixed log window: October 31, 15:40 → November 1, 15:40 Asia/Shanghai; UTC `2026-10-31T07:40:00Z` → `2026-11-01T07:40:00Z`.
- Three preceding, adjacent 24-hour windows were inspected back to October 28, 15:40 Asia/Shanghai. Supabase log queries are limited to 24 hours per request.
- Database checks: statement statistics, connections/waits, table activity, performance advisors, six live cron definitions and seven days of cron history.
- CPU numbers below are sums of `cpu_time_used` on function Shutdown logs. They describe logged function executions, not host CPU utilization, a complete billing meter, or database CPU. Shutdown and request counts differ; do not divide them as if every request has a matching shutdown record.
- Latencies are gateway/runtime elapsed times, including network and database waits; they are not CPU time. Small-sample p95 values are particularly unstable.
- Cloudflare usage could not be inspected: `wrangler whoami` reported an expired token that could not refresh. Yandex CLI was unavailable. No authenticated monitoring tabs were exposed to the browser tool. LiveKit usage and provider invoices were not available through the connected tools. These services are **not verified** by this report.
- No host CPU/memory time series, billing history, compute-size history or historical query-stat snapshots were available through the Supabase tools. Consequently this report cannot confirm or rule out an actual monetary spike across providers.

## Latest complete 24 hours

| Function | Requests | Mean elapsed | p95 elapsed | Maximum elapsed | Recorded CPU total | Maximum CPU per shutdown |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| web-push | 1,440 | 721 ms | 1,345 ms | 4,027 ms | 102.276 s | 114 ms |
| exam-media | 1,436 | 799 ms | 1,437 ms | 3,873 ms | 94.146 s | 127 ms |
| course-maintenance | 24 | 1,459 ms | 2,080 ms | 3,413 ms | 1.574 s | 211 ms |
| course-platform | 19 | 2,212 ms | 5,628 ms | 5,628 ms | 2.686 s | 298 ms |
| pwa-session-handoff | 5 | 831 ms | 1,502 ms | 1,502 ms | 333 ms | 84 ms |

Total: **2,924 requests**, **201.015 seconds of recorded function CPU**, **zero function 5xx responses**. Other deployed functions had no requests in this window. A slightly later rolling-window memory check found maxima below 16 MB among observed shutdown records; no CPU/memory termination reason appeared in those records. This does not measure the database host.

Among complete hourly buckets in the rolling November 1 inspection, function request counts were 120–131/hour and recorded CPU was about 7.85–10.44 seconds/hour. The inspected recent hour-by-hour series did not show a large CPU burst.

## Finding 1 — exam cleanup added permanent idle work

**Verified:** `live-exam-expiry` and `live-exam-media-cleanup` first ran October 30 at 04:03 UTC / 12:03 Asia/Shanghai. Each is scheduled every minute. At inspection the database contained **zero exams**, **zero open rooms in database state**, and **zero pending cleanup records**. This does not independently inspect the LiveKit room inventory.

| Window ending at 15:40 Asia/Shanghai | exam-media requests | Recorded exam-media CPU |
| --- | ---: | ---: |
| October 29 | 0 | 0 s |
| October 30, deployment partly inside window | 217 | 13.645 s |
| October 31 | 1,434 | 100.091 s |
| November 1 | 1,436 | 94.146 s |

The maintenance branch calls `exam_job_check` and `live_exam_cleanup` on each invocation. The expiry cron also calls cleanup directly. Thus the new schedule adds approximately **1,440 Edge Function calls/day**, approximately **2,880 REST RPC requests/day**, plus **1,440 direct SQL cleanup calls/day**, even when there are no exams. At constant cadence the Edge Function portion alone is **43,200 invocations per 30 days**. Actual log counts can differ slightly from scheduled counts.

**Recommended:** retain the one-minute database expiry and access-revocation guarantees, but avoid launching the media function unless an exam is open or provider cleanup is pending. Keep retries for provider outages and terminal-room deletion. Simply slowing both jobs would change the existing removal guarantees.

Source: `supabase/migrations/20261030035439_live_exam_backend.sql:91–109`, retention replacement in `20261030040732_live_exam_retention_guards.sql:8`, and `supabase/functions/exam-media/index.ts:52–90`. Live cron history independently confirms the schedules and start time. No change was implemented.

## Finding 2 — push delivery polls an empty queue

**Verified:** 1,440 function requests in the fixed window. A rolling log check around 07:43 UTC returned **1,439 delivery summaries**, all reporting delivered/retry/expired/failed/skipped = 0. This supports idle polling for that inspected day, not a claim that push is never used.

The handler fetches configuration if its per-isolate cache is empty, then claims jobs even when there is nothing to send. The rolling gateway logs showed 1,408 configuration reads and 1,438 job claims. The in-memory cache therefore does not eliminate most configuration reads under the observed execution lifecycle.

**Recommended:** check for eligible queued jobs before dispatching the delivery function; retain short retry cadence when jobs exist and preserve lease/retry semantics. Both minute-based jobs together create a nominal **86,400 Edge Function invocations per 30 days** before user traffic. Their recorded CPU is only about 3.27 minutes/day in this window, so this is measurable overhead rather than a severe compute incident.

Source: `supabase/functions/web-push/index.ts:38–102`; confirmed live cron `aura-web-push-minute`. No change was implemented.

## Finding 3 — a real course-portal traffic burst, now subsided

| Window ending at 15:40 Asia/Shanghai | course-platform requests | Recorded CPU |
| --- | ---: | ---: |
| October 29 | 494 | 32.831 s |
| October 30 | 933 | 77.353 s |
| October 31 | 118 | 9.636 s |
| November 1 | 19 | 2.686 s |

Peak inspected hour: **October 29, 16:00–17:00 Asia/Shanghai**, 222 requests, mean 1,203 ms and maximum **10,714 ms**. Follow-up method-level inspection identified 217 POSTs from two signed-in accounts plus five anonymous OPTIONS preflights; the original three actor values included the empty preflight actor. The busy 24-hour window had no function 5xx responses; maximum recorded course-function CPU was only 322 ms per shutdown. Logs do not include action bodies, so they cannot prove how many requests were reads, previews, writes, tests, or duplicate client refreshes. See [the follow-up](backend-compute-followup-2026-11-01.md) for attribution and the slowest request's downstream trace.

**Code-level amplification:** the local course handler retrieves the entire course snapshot before branching by action, including student lookup, then normalizes and filters it. Even a small authorized lookup can incur full-state work. The live database has approximately 2,138 course records. This identifies a likely scaling risk; it does not prove the October 29 burst was caused by that implementation or quantify database CPU during it.

**Recommended:** measure actions separately, deduplicate concurrent frontend loads, and investigate a cheaper scoped/versioned read path while preserving authorization and transaction correctness. Record action, duration and payload size without student data or credentials.

Source: `supabase/functions/course-platform/index.ts:39–116`; `loadCourses` callers include staff, student, course-management and teacher-cohort screens. No change was implemented.

## Database findings

**Current health snapshot:** one other active connection, no lock waits and no transactions older than one minute. Cumulative database counters showed zero deadlocks. The project reported ACTIVE_HEALTHY. These point-in-time checks do not establish the absence of earlier saturation.

**Seven-day cron history:** all six jobs had zero recorded SQL job failures. Media cleanup and expiry each had 3,100 runs since introduction; push had 10,080 runs; each hourly job had 168; daily schedules had seven. Mean SQL execution/dispatch times were 15.50 ms for expiry, 18.69 ms for media dispatch, 19.83 ms for push dispatch, 36.97 ms for course dispatch, 93.80 ms for notification generation and 98.59 ms for daily schedules. An HTTP dispatch marked succeeded does not prove the remote request succeeded; the function logs were checked separately.

**Expensive query families, cumulative statistics:**

| Query family | Calls | Mean DB execution | Maximum DB execution | Total DB execution |
| --- | ---: | ---: | ---: | ---: |
| Realtime list_changes | 1,347,628 | 6.15 ms | 8,967 ms | 8,288.9 s |
| Unfiltered lesson_homework_register query | 5,983 | 868.97 ms | 7,960 ms | 5,199.1 s |
| course_platform_snapshot | 12,358 | 129.35 ms | 3,359 ms | 1,598.5 s |
| staff_homework_history | 2,501 | 166.24 ms | 2,982 ms | 415.8 s |

These statement entries began accumulating in September or October and include old application behavior. They are elapsed execution time, not CPU or billing. In a later short snapshot the three application entries above had not increased, while Realtime had 53 additional calls and about 336 ms additional elapsed execution. That short sample is not a daily baseline.

Recent rolling gateway logs showed 11 staff-homework-history requests averaging **1,128 ms** with a **2,863 ms** maximum; course snapshots averaged **606 ms** across 23 requests, maximum **4,023 ms**. Gateway time includes overhead beyond database execution. Homework remains a useful performance target, but the older unfiltered query's 5,199 seconds must not be presented as today's cost spike.

Database cumulative temporary-file traffic was about **193.6 GB** since the recorded database stats reset, not current occupied disk space or a daily total. Retained statement statistics did not attribute most of that history. Some monitoring queries in this audit themselves spilled a few MB. No application spill incident can be attributed from these counters; a time-series/delta investigation would be needed.

Performance advisors reported three foreign keys without covering indexes: `private.live_exams.class_id`, `private.pwa_session_handoffs.user_id`, and `private.student_billing_pauses.(class_id, student_id)`. They are INFO notices and no associated spike was established. Ten indexes were reported unused; this alone is insufficient reason to remove them, particularly new exam indexes. [Advisor explanation](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys).

## Additional scaling risk, not an observed spike

The live-exam hook polls every five seconds while mounted, without a document-visibility check or an in-flight guard. Each mounted hook can attempt **720 list requests/hour**; 100 continuously mounted hooks would attempt 72,000/hour before browser throttling and failures. Retries of queued diagnostics add work. This is a code-based projection, not measured traffic: no live exam-list traffic appeared in the latest inspected gateway top paths, and the database currently had no exams.

Recommended: suspend hidden-tab polling, deduplicate shared consumers, prevent overlapping refreshes, and use adaptive cadence while preserving timely exam state updates. Source: `src/lib/exams/local-store.ts:127–177`.

## Cost interpretation and next priorities

Supabase bills database compute by instance size and running hours, independent of instantaneous query usage. More SQL execution does not automatically mean an immediate compute charge increase. [Compute billing](https://supabase.com/docs/guides/platform/manage-your-usage/compute).

Edge Function billing is based on invocation counts above the applicable quota; OPTIONS requests are excluded. The two minute jobs' nominal 86,400 monthly calls by themselves fit below the currently documented 500,000 Free-plan quota, but the organization's actual plan, shared usage and invoices were not checked. CPU savings cannot be converted directly to a dollar saving. [Invocation billing](https://supabase.com/docs/guides/platform/manage-your-usage/edge-function-invocations).

Priorities:

1. Gate empty push and exam-media dispatches, retaining timely delivery, expiry, reconciliation and retries.
2. Instrument course action timings and scope expensive reads; investigate the homework endpoint's latency with representative authorized requests.
3. Make exam polling visibility-aware and non-overlapping before concurrent usage grows.
4. Reconnect Cloudflare monitoring and inspect Supabase/LiveKit billing and usage history to close the cross-provider monetary question. Inspect actual LiveKit participant minutes and transfer rather than assuming database state proves media usage is zero.

## Reproduction

Use Supabase `query_logs`, with both explicit ISO window arguments. Do not repeatedly poll logs. Core request query:

```sql
select log_attributes['request.pathname'] as path,
       count(*) as requests,
       round(avg(toFloat64OrZero(log_attributes['execution_time_ms']))) as avg_ms,
       quantileExact(0.95)(toFloat64OrZero(log_attributes['execution_time_ms'])) as p95_ms,
       max(toFloat64OrZero(log_attributes['execution_time_ms'])) as max_ms,
       countIf(toInt32OrZero(log_attributes['response.status_code']) >= 500) as errors_5xx
from logs where source = 'function_edge_logs'
group by path order by requests desc;
```

Use Shutdown records in `function_logs`, grouped by `function_id`, to sum `cpu_time_used` separately. Read-only SQL checks used `extensions.pg_stat_statements`, `pg_stat_database`, `pg_stat_activity`, `pg_stat_user_tables`, `cron.job`, and `cron.job_run_details`. Avoid selecting cron command bodies, configuration/Vault values, request headers or student records into exported artifacts. Do not reset counters or rerun mutation-based benchmark scripts against production.
