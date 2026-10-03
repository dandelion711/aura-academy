# Live exam camera monitoring: implementation brief

Prepared 3 October 2026. Working feature name only. This document gathers implementation requirements; it does not implement or deploy the feature.

## Confirmed scope

- Students connect from around the world.
- First release targets up to 10 simultaneous student camera feeds per exam. Keep the architecture extensible beyond 10.
- Support both paper exams and computer exams. The filming phone is a separate device from any computer used for the exam.
- Use managed video hosting. LiveKit Cloud is the recommended candidate, subject to account setup and representative network tests.
- Live video only: no microphone capture, audio, platform video recordings, or teacher/student communication in the first version.
- Reuse the existing Aura accounts and cohort relationships.

## Decisions still needed from the owner

These are product or operating decisions, rather than implementation details the owner needs to design.

| Decision | Information needed | Proposed starting point |
| --- | --- | --- |
| Exam duration | Typical duration and maximum duration, including setup time | Configurable duration, enforced end time, teacher extension while the session is open; choose the maximum after receiving actual exam lengths |
| Usage and spending | Approximate exam sessions per month, number of exams running at the same time, monthly video-service budget ceiling | Free service project for the prototype; production plan selected against usage, with spending alerts |
| Pilot locations | Main student countries, especially whether mainland China or restrictive institutional networks are included | Test the actual initial countries and networks; do not treat worldwide coverage as guaranteed connectivity |
| Student privacy | Adult/minor age ranges, school operating country, any required media-processing locations, existing notice/guardian process and retention policy | Desk framing guidance, clear notice before starting, explicit start/stop controls; policy supplied by the school before real-student rollout |
| Staff authority | Who can create sessions, view live feeds, and end sessions; whether another teacher or an administrator can observe or take over | Assigned cohort teachers create; only explicitly designated staff view; administrative management does not automatically grant live viewing |
| Session workflow | Scheduled exams, immediate sessions, or both; cohort-wide or selected students; whether linked to a subject or lesson | Both scheduled and immediate sessions; selected roster from one cohort; optional subject/lesson reference without billing effects |
| Interruptions | Late-entry rule, rejoin rule, teacher-disconnection behavior, treatment of student camera failure | Automatic student reconnection, visible technical warnings, teacher review without automatic grade penalties; late admission controlled by teacher |
| History | Whether to retain join/leave times, interruptions, and teacher observations; retention length and who may see them | Minimal technical session history for 30 days, subject to school policy; no saved images or videos; teacher notes deferred |
| Launch configuration | Pilot domain/deployment, target launch date, provider account owner, people/devices available for a mock exam | Separate test provider project and staging deployment before production |

The provisional defaults can be accepted together. Duration, usage, budget, relevant countries, student age/policy context, and launch account/deployment details cannot be established from the repository.

## Findings from the repository

| Existing component | What can be reused or must be respected |
| --- | --- |
| `package.json` | React 19, TanStack Start/Router, Supabase JS, existing UI components; `qrcode.react` already available. No current LiveKit dependency. |
| `src/context/AuthProvider.tsx` | Active-account validation, live authentication, preview-mode separation. Preview identities must never receive real media tokens. |
| `src/routes/portal.tsx` | Teacher/student portal selection. Session deep links need a new route or an explicitly validated search field; preserve the destination through phone sign-in. |
| `src/components/portal/StaffPortal.tsx` and `StudentPortal.tsx` | Staff session-management entry and student upcoming/open sessions entry. Lazy-load media code. |
| `src/lib/course-platform/domain.ts` and `portal-adapter.ts` | Course-engine IDs are distinct from projected portal UUIDs. Use the authoritative identity mapping rather than assuming IDs match. |
| `supabase/functions/course-platform/index.ts` | Established server authentication and current-role checks. Prefer a dedicated exam service over expanding billing/course commands. |
| Existing SQL membership helpers | `private.is_teacher_of_class` includes administrators and cohort teachers; it is broader than explicit permission to watch a sensitive live session. Student date/pause eligibility also needs more precise checks than historical enrollment alone. |
| `src/lib/certificates/domain.ts` | Assessments contain scores and document links. They are not live exam sessions; keep surveillance state separate from grades and certificate evidence. |
| `src/lib/notifications.ts` | Existing notification kinds do not include exams. Session discovery can start through the portal; notifications require an intentional schema/type addition if selected. |
| `src/i18n/locales.ts` | English and Russian catalogs; include both in the feature. |
| `docs/yandex-hosting.md` | Cloudflare and Yandex application builds share Supabase. Video must use its own managed media infrastructure regardless of application host. |
| Existing test scripts | Unit tests, database policy tests through PGlite, and browser scripts provide places for acceptance coverage. Actual phone/browser/media testing remains necessary. |

The local `.env.local` contains Supabase client configuration variable names. No LiveKit variables were found there. This was a name/presence check only: no secret values were printed, and hosted configuration was not audited.

The checkout already contains unrelated changes to cohort setup and portals. Only this brief was added for this request; implementation must preserve those changes.

## Proposed architecture

```mermaid
flowchart LR
  Phone[Student phone browser] -->|Sign-in and session access| API[Exam API on Supabase Edge Functions]
  Teacher[Teacher browser] -->|Roster and session control| API
  API --> DB[(Supabase: sessions, access, events)]
  API -->|Room control and signed join tokens| Media[Managed LiveKit media service]
  Phone -->|Camera video| Media
  Media -->|10 independent feeds| Teacher
  Media -->|Signed lifecycle webhooks| Hook[Webhook receiver]
  Hook --> DB
```

Use one media room per exam. Student tokens publish camera video and cannot subscribe to peer media or publish arbitrary data. Teacher tokens subscribe without publishing camera/microphone tracks or administering rooms directly. Server code performs room management. These grants are supported by [LiveKit tokens and permissions](https://docs.livekit.io/frontends/reference/tokens-grants/).

Do not place student emails, full names, or school records in shared room metadata. Disabling subscriptions does not itself promise that peer participant identities are secret. Use opaque media participant IDs; deliver the name mapping only through the authorized teacher API.

Supabase stores application state and authorization, while the media service transports video. Realtime can carry application status updates; camera frames should not pass through database writes, Storage uploads, or Realtime messages. [Supabase Realtime overview](https://supabase.com/docs/guides/realtime)

## Proposed data model

Final names and fields can be selected during implementation.

- `exam_sessions`: UUID, portal class UUID, optional subject/lesson reference, title, creator, exam format, scheduled start, hard end, status, actual start/end, internal provider room name, configured student limit, policy version, cancellation/closing reason.
- `exam_session_staff`: session, staff profile, explicit permissions to monitor/manage, assignment/revocation timestamps. Avoid automatic live-view access for every administrator or teacher.
- `exam_participants`: session, student profile, opaque provider identity, admission state, notice acknowledgement/version, technical state, first join/last leave. Unique student/session membership.
- `exam_connection_events`: server/provider-derived joins, leaves, publication changes, closure and removal events; event ID deduplication, timestamp and minimal technical context. Distinguish untrusted client reports from authoritative facts.
- Optional internal operation/outbox records: room creation, ending, removals and reconciliation retries. Database and provider API calls are not a single transaction.

Enable row-level security on exposed tables and grant only the required operations. Students read their own membership and eligible session details, without staff notes, other students' records, or provider credentials. Staff access is session-specific. Student clients cannot mark themselves admitted, alter a roster, write authoritative events, or change session end times. [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security)

Select roster members against authoritative enrollment for the exam date, including pauses and departures. Recheck active account and session access when issuing credentials. Define how later enrollment/role changes revoke an active connection. Keep all timestamps in UTC and display the appropriate user/course time zone.

Session creation and admission must atomically enforce 10 student publishing slots, including concurrent join attempts. Provider room capacity also includes designated teacher/observer connections; a provider participant limit of 10 would leave no room for the teacher.

## API and lifecycle requirements

Proposed authenticated operations: list eligible sessions, create/update/cancel, select roster and staff, open preparation, start, admit late student, obtain join token, report local technical state, leave, remove/revoke, extend, and end. API derives user identity and grants from the authenticated account and database, never from a client-supplied role or room name.

Proposed lifecycle: `scheduled -> preparing -> live -> closing -> ended`; cancellation is a separate terminal state. Preparation permits guided camera checks while authorized staff are present. The exact join window and hard maximum duration depend on the owner's timing decision.

Ending must first prevent new application credentials, then disconnect/revoke every identity issued credentials, including disconnected participants, and close the room; retry partial failures through reconciliation. Removing a student must prevent old credentials from restoring access. Token expiry alone is insufficient to end an already connected session. Validate current LiveKit Cloud revocation behavior, including refreshed tokens and explicit revocation cutoffs, in an integration test. [Token lifecycle](https://docs.livekit.io/frontends/reference/tokens-grants/), [room-management API](https://docs.livekit.io/reference/server-sdk-js/classes/RoomServiceClient.html)

Use a server-side expiry/reconciliation job to close sessions after their hard deadline even if all browser tabs disappear. A browser timer or in-memory function timer is insufficient. Clients also stop local tracks on completion, leave, logout, page disposal, and local expiry. A disconnected phone may need its local watchdog or user action to stop capture, so distinguish the end of remote viewing from local camera state.

The provider webhook endpoint receives provider authentication, not a Supabase user's JWT. Configure its gateway accordingly, then validate the provider signature against the raw request body before accepting events. Deduplicate retries, handle delayed events, and reconcile against room state because webhook delivery is not guaranteed. [LiveKit webhooks](https://docs.livekit.io/intro/basics/rooms-participants-tracks/webhooks-events/)

Rate-limit token issuance and room operations, use bounded payloads, return credentials with `Cache-Control: no-store`, and keep tokens out of query strings, application logs and persisted browser storage.

## Phone experience

- Open a portal session or QR/deep link, authenticate, and retain the chosen session after login. A QR code contains a locator, not access credentials.
- Explain what is visible, who can view, that microphone/recording are off, the exam end time, and how to stop.
- Show local preview before publishing. Prefer the rear camera, with manual device choice and fallback where unavailable. Guide framing for paper and computer desks without requesting a room sweep.
- Publish after an explicit start action. Require visible/foreground operation; request wake lock where supported and handle release/reacquisition.
- Show connection state, whether camera video is being sent, and whether authorized monitoring staff are connected. A visible distinction between connected and monitored prevents a false impression of supervision.
- Handle denied permission, missing/busy camera, app switching, calls, screen lock, orientation changes, weak networks and Wi-Fi/mobile handoffs with recovery instructions.
- Provide an explicit stop/leave action; report departure to the teacher without automatically treating it as misconduct.

Camera APIs require a secure context and permission. Wake lock may be denied or released by the system and applies to active documents, so it cannot promise background streaming. [Camera API](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia), [wake lock API](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API)

Starting media defaults to benchmark: capture up to 720p at 10–15 fps; send roughly 180p–360p previews, with a higher-resolution focused view. Choose actual encodings after testing desk visibility, heat, battery and bandwidth. Use H.264/VP8 compatibility as part of the device test rather than assuming every codec works equally well. [LiveKit encoding controls](https://docs.livekit.io/transport/media/advanced/)

## Teacher experience and truthful stream status

- A desktop grid keeps all 10 student feeds visible, with persistent names and roster placeholders for students who have not joined.
- Enlarge/pin a selected feed while preserving the remaining previews. Adaptive resolution follows tile size; selecting a student does not need a second camera stream. [Adaptive streaming](https://docs.livekit.io/guides/room/receive)
- Show joining, live, camera paused, degraded connection, reconnecting, stalled video, left and removed as distinct states.
- Distinguish intentionally paused subscriptions or a backgrounded teacher dashboard from student camera failure. Alert the teacher when the dashboard is no longer actively receiving the expected previews.
- Determine live video from arriving/decoded frames and track state, rather than socket connectivity or a client heartbeat alone. An unchanged desk image is not evidence of a frozen stream.
- Use a provisional stale-frame warning after about 10 seconds, tuned in device/network testing. Label a retained frame as stale, or replace it with a warning; never present it as fresh video.
- Show counts for expected, connected and receiving video, plus elapsed/remaining time and clear end-session controls.
- Treat connection failures as technical events for human review. This feature supplies a desk view; it does not establish identity, visibility outside the frame, or what software is open on the exam computer.

Decide the teacher-disconnection rule before rollout. A proposed five-minute reconnect grace can be piloted, with students visibly informed and server-side closure if no authorized observer returns. This remains an owner decision because it affects interrupted exams.

## Service setup, compatibility and cost

Registry checks on 3 October 2026 returned `livekit-client` 2.22.3, `livekit-server-sdk` 2.19.1 and optional `@livekit/components-react` 2.9.24. The React component package declares React/React DOM >=18 and LiveKit client ^2.20.1, which fits the app's React 19. A custom grid can use the client SDK without adding the component package or audio-filter packages.

A local Deno smoke check imported server SDK 2.19.1, signed a token using invented test credentials, and confirmed room create/delete, participant removal and webhook-verifier methods were available. It made no provider API calls and added no project dependencies or lockfile changes. Hosted Supabase execution, real webhook verification and actual media remain unverified.

Required deployment inputs:

- Provider project/account under school ownership, chosen plan and spending controls; separate test/production projects if practical.
- `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` in the exam function's secret configuration. The secret and management credentials remain on the server; clients receive the endpoint and restricted, temporary join credentials.
- Public HTTPS webhook address, configured provider webhook signing validation, and an expiry/reconciliation job.
- Target application origin/domain and deployment path, with working mobile sign-in/deep links. Configure permissions/CSP/connectivity headers against the actual endpoint and test both deployed builds if both are used.
- School privacy notice/policy version and configured event-history retention/deletion schedule.

Configure server secrets through the deployment environment, rather than pasting them into chat or committing them. [Supabase function secrets](https://supabase.com/docs/guides/functions/secrets)

For 10 students, one teacher and a 60-minute session: `(10 + 1) * 60 = 660` connection minutes. At an assumed received average of 250 kbps per student: `10 * 250,000 * 3,600 / 8 / 1,000,000,000 = 1.125 GB` downstream, before transport overhead and focused-view upgrades. A second teacher receiving all feeds roughly doubles media downstream. Longer setup time also counts. These are planning inputs, not measured device requirements.

Current published tiers: Build $0/month, 5,000 minutes and 50 GB; Ship starts at $50/month, 150,000 minutes and 250 GB, then $0.0005/minute and $0.12/GB. For illustration, 100 such one-hour sessions total 66,000 minutes and roughly 112.5 GB at that assumed preview bitrate. [LiveKit pricing](https://livekit.com/pricing)

The free project's allowance is a hard cap: it should not be relied on for real exams without checking remaining capacity. Published free concurrency is 100 total participants across rooms; the documented video-subscription limit is 100 per participant. Those are provider limits, not a promise a laptop or teacher can usefully monitor 100 cameras. [Provider quotas](https://docs.livekit.io/deploy/admin/quotas-and-limits/)

Managed connectivity supports a TURN/TLS fallback on TCP 443 for restricted networks, but institutions may still need provider domains allowed. Test student camera access, media connectivity and portal login in each relevant country. Region pinning affects routing and may change plan/cost; establish any required locations before choosing the plan. [Firewall configuration](https://docs.livekit.io/deploy/admin/firewall/), [region pinning](https://docs.livekit.io/deploy/admin/regions/region-pinning/)

## Implementation sequence and verification

1. Resolve owner decisions and set up a test provider project. Establish representative phones, teacher hardware, countries and exam length.
2. Prove one phone-to-teacher stream through the planned authenticated service; verify server SDK and webhook behavior in hosted Supabase.
3. Add separate session tables, explicit staff/roster authorization, lifecycle API and provider cleanup with retries.
4. Add the phone setup/join flow and desktop grid; preserve the established portal style and English/Russian localization.
5. Add stream-health display, reconnection, duplicate-device handling, hard expiry, retention and usage monitoring.
6. Run the following acceptance checks and a full-length 10-phone mock exam before production rollout.

Required acceptance checks:

- Unauthorized users, unrelated teachers, inactive accounts and preview accounts cannot obtain credentials or read the roster. Student grants cannot receive peers' video or publish audio/data.
- Guessed session identifiers and modified roles/room names do not expand access. Shared participant metadata does not expose student emails or other school records.
- Two simultaneous last-slot admissions cannot exceed 10 student publishers. Additional staff count separately. One student's second phone cannot silently create an extra slot.
- Ending, expiry and removal stop remote viewing and reject stale/reissued credentials, including provider-refreshed tokens. Test provider outage during closure and subsequent reconciliation.
- Invalid webhooks are rejected; retries are idempotent; out-of-order or missed events do not reopen an ended session or misstate current access.
- Permission denial, camera mute, screen lock, backgrounding, browser reload, brief network loss and teacher disconnect produce accurate states and useful recovery.
- All 10 feeds remain visible while one is enlarged. Test camera framing/readability, latency, actual upload/download, laptop CPU, phone heat and power over the owner's longest exam.
- Account login and capture work on representative iPhone Safari and Android Chrome devices, on mobile and Wi-Fi networks in the actual pilot countries. Do not substitute ten videos from one laptop for ten real phones.
- Logs contain no media, access tokens or secrets. Retention cleanup works. Exam operations do not change lesson charges, attendance, assessments or certificates.

Testing targets and numerical pass criteria should be finalized against actual pilot devices and networks. The initial development estimate remains approximately 3–5 days for a proof of concept and 2–4 weeks for a usable pilot with one experienced developer; it excludes policy work, account procurement and waiting for geographically distributed device tests.

## Evidence boundaries

Verified: relevant repository structure, local configuration-variable presence, current registry versions/peer requirements, documented provider capabilities and pricing, and local Deno SDK token-signing compatibility.

Not yet verified: provider account/billing setup, current hosted database/function deployment, live cross-country connectivity, actual phone/browser behavior over a full exam, provider-managed cleanup/revocation in this integration, and school privacy requirements. These are implementation/pilot prerequisites rather than reasons to delay writing the feature once its product defaults are selected.
