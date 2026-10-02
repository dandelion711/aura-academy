# Portal refresh and animation investigation

Investigated on 2 October 2026. The findings below describe the original behavior. The subsequent implementation and verification are recorded at the end.

## Findings

### Pie chart skips to its finished state — reproduced

`src/components/portal/StatusMixChart.tsx:22` creates a new filtered data array on every render. The installed Recharts 2.15.4 chart treats changed child props as an update and increments its animation ID (`node_modules/recharts/es6/chart/generateCategoricalChart.js:2053`). `Pie.getDerivedStateFromProps` then saves the previous **target** sectors as `prevSectors`, rather than the partly drawn sectors (`node_modules/recharts/es6/polar/Pie.js:339`). When the refreshed numbers are unchanged, those previous target sectors equal the new target sectors. `renderSectors` switches directly to static rendering (`Pie.js:288`). This finishes an in-progress animation abruptly.

An isolated browser comparison used the actual `StatusMixChart`, with synthetic counts 25/2/3, no GSAP imports, and no API requests. Both charts mounted together. Only the second received a new array with identical values at 850 ms. SVG sector paths were compared with their final geometry at 2301 ms:

| Sample | Unrefreshed chart | Refreshed chart |
| --- | --- | --- |
| 751 ms | Incomplete | Incomplete |
| 1001 ms | Still incomplete | Already exactly equal to final geometry |
| 2301 ms | Complete | Complete; same geometry as control |

The installed Pie defaults include a 400 ms delay and a 1500 ms animation. The portal does not configure this independently of GSAP or explicitly apply reduced-motion preferences to the Recharts animation. The chart's abrupt completion can therefore occur in ordinary motion mode too.

### Notification inbox disappears during refresh — confirmed in source

`src/components/portal/NotificationCenter.tsx:149` sets `loading` to true whenever `refreshVersion` changes. At line 214, loading replaces the entire existing list with “Loading notifications…”. Successful completion restores the list. Existing data is still in state during this interval; it is deliberately omitted by the render branch. This is not an opacity animation.

The notification bell differs: its provider does not set loading back to true on background refresh. However, a provider error replaces the bell's cached messages with an error panel until a later successful refresh clears it (`NotificationCenter.tsx:91`). The inbox's normal loading replacement does not by itself explain a disappearing bell menu.

### Focus changes cause excessive refreshes — confirmed

`src/context/NotificationProvider.tsx:60` refreshes on window focus, becoming visible, coming online, every visible minute, realtime changes, and successful realtime subscription. These sources are not coalesced. A sequence counter discards superseded results but does not cancel their HTTP requests.

Every accepted successful notification response increments `refreshVersion`, even when no notification changed (`NotificationProvider.tsx:49`). `StudentPortal.tsx:1118` observes that version and reloads both student data and the course snapshot. Its successful result creates fresh chart inputs. Thus an unchanged inbox poll can refresh unrelated attendance charts.

[Supabase documents that SIGNED_IN can fire when refocusing a tab](https://supabase.com/docs/reference/javascript/auth-onauthstatechange). The installed auth client also recovers sessions when visibility returns and emits SIGNED_IN for an existing valid session. The application's `src/lib/auth-session.ts:119` handles this by loading the profile again. Its pending-token check only deduplicates requests while a profile request is in flight; it does not reuse a completed same-session profile. The new user object restarts both the notification-provider effect and student-data effect, whose dependencies include the whole user object.

A synthetic check of the actual `createAuthSession` received INITIAL_SESSION, awaited completion, then received SIGNED_IN with the exact same session object. It performed two profile loads and published a different user object for the same authenticated account. No credentials or live authentication requests were used.

The auth callback already defers profile queries with `delay(0)`. This investigation found no basis to diagnose a synchronous Supabase auth-callback deadlock.

### Rare portal load error — escalation and lost details confirmed; original request failure unconfirmed

`StudentPortal.tsx:1106` combines student-data and course-snapshot loading with Promise.all. Any failure sets the page error. The error branch at line 1139 takes precedence over already loaded valid data, so a failed background refresh replaces the whole portal with an error panel.

`src/lib/portal-api.ts:1017` throws Supabase response errors directly. These can be plain objects. `StudentPortal.tsx:1113` only preserves a message for an Error instance and otherwise displays “Could not load portal data”, discarding the original message, code, and details.

A synthetic fetch failure through the installed Supabase client returned:

```json
{
  "transportMessage": "TypeError: Synthetic offline failure",
  "errorInstance": false,
  "status": 0,
  "displayed": "Could not load portal data"
}
```

This reproduces the exact generic-message mechanism without contacting a server. It does not establish that an offline failure caused the user's historical occurrence.

The browser's captured error/warning log was empty during inspection. In the project's available preceding-24-hour logs, the five student-data REST endpoints returned only HTTP 200. The course-platform function had 1245 HTTP 200 responses, two 400s, and two 401s across all accounts/actions. The failures were on 1 October, and the logs inspected do not identify their action or connect them to the reported occurrence. They are not sufficient evidence to name the original failed request. Client-side transport failures can also lack a server log entry.

The GSAP entrance hook depends on the selected view and readiness, not notification refresh versions (`PortalShell.tsx:387`, `use-page-entrance.ts:73`). It makes no data requests. There is no demonstrated GSAP cause for the rare request failure.

## Repair direction

Coalesce focus/realtime refreshes, keep stable same-account user identity where profile fields are unchanged, and separate notification freshness from unrelated portal-data invalidation. Keep loaded content visible during background refresh and preserve useful request errors with their source. Stabilize chart props when values are unchanged so background responses cannot interrupt an entrance animation, and configure chart motion preferences explicitly. Validate changed chart values during an in-progress animation separately from identical refreshes.

The isolated browser fixture and synthetic auth fixture were temporary. Existing application edits were preserved.

## Implemented fixes and verification

- Focus, visibility, subscription and timer requests now share a debounced queue. Concurrent passive requests join the active batch; mutations and realtime events receive one fresh trailing batch. Unmount cancels pending work and invalidates in-flight results. Notification state resets when the account changes.
- Inbox freshness and portal-data freshness have separate versions. Unchanged inbox-only refreshes no longer reload student/course data. Focus and visible-minute checks still refresh portal information, and meaningful notification changes invalidate it. Profile access is still revalidated, with stable user identity when profile fields are unchanged.
- The inbox, notification bell, student/staff portal and record detail retain loaded content during background refresh and transient failures. A retry notice communicates the failure. New inbox filters and new record identities do not display the previous selection's data.
- The chart memoizes unchanged values and isolates its plotted children. Genuine changes arriving during animation are buffered until completion; the latest values then animate from the completed geometry. Empty updates settle to the empty state. The chart explicitly uses the current reduced-motion preference, including live preference changes.
- Supabase plain-object errors are converted to Error instances with the request resource, diagnostic code, details, hint and original cause preserved. The student and staff loaders name the failed resource; function failures preserve their HTTP status.

### Live authentication failure caught during implementation

A live course read failed with HTTP 401. Server logs for 2 October, 09:15–09:32 UTC showed Auth `/user` rejecting requests with HTTP 403 and `session_not_found`, while the course function returned 401. Explicit recovery then returned `refresh_token_not_found`. This identifies a missing/revoked server session for that occurrence; it does not prove all earlier occurrences had the same cause.

The installed Auth client can retain a session after refresh-token rejection while its access token has not expired. REST profile queries can therefore continue to return data even when the function's Auth user check rejects the server session. Course **reads** now attempt authentication recovery once, with concurrent readers sharing recovery. Confirmed invalid refresh-token/session errors clear only the unchanged local session and return to sign-in; transient errors retain the workspace. Account/token comparison prevents an old recovery failure from signing out a newly signed-in account. Mutations are never automatically replayed.

The live missing-session case returned to the login form. Signing in again with the authorized account restored the course data and inbox.

### Checks

The chart browser fixture used the real production component with synthetic data and simulated motion preferences. Normal and reduced modes both passed seven checks: populated sectors, unchanged-refresh behavior, matching final geometry, buffering during entrance, applying the latest changed values, settling to empty, and static reduced motion. This was a JS media-query simulation, not a native OS preference test.

The integration fixture compiled the production notification-provider, inbox and student component source with synthetic auth/network dependencies and a simple shell. Its seven checks passed: initial rows, cached rows during loading, focus/visibility request coalescing, no portal reload for unchanged inbox-only refresh, inbox retention on failure, portal retention on failure, and preservation of the error code. One paired focus/visibility event produced one bell request, one full-inbox request, one student load and one course load. A separate unchanged inbox refresh produced zero student/course loads.

All 241 unit tests pass. The permanent regression tests cover queue deduplication, trailing requests, logout cancellation, retries, stable/changed profiles, plain-object errors, and bounded read-only authentication recovery. Application TypeScript and production build pass; changed-file lint has zero errors and the existing provider export warning. Repository-wide lint has unrelated existing errors in installed skill scripts and other source/test files. Temporary browser fixtures were removed and the final build contains no fixture pages.

The live inbox and keyboard-highlighted notification popup were visually verified after fresh sign-in. [Verification screenshot](/tmp/aura-design-review/portal-refresh-fixed.jpg).
