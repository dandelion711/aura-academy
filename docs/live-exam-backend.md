# Exam backend — 30 October 2026

## Deployed configuration

Four migrations are applied to the Aura University Supabase project. `exam-media` is deployed with its own authentication: user requests validate Auth getUser and then the database authorization RPC; scheduled jobs validate a private random job credential; webhook requests validate LiveKit signatures against the raw request body. Disabling the gateway JWT check is required for provider/job authentication and does not make these operations public.

The existing Aura LiveKit project is configured, in Frankfurt. A separate approved API key named Aura exam backend was created and its URL/key/secret saved in encrypted Supabase Edge Function secrets through the dashboards. The existing key was preserved. No billing plan was changed. LiveKit sends signed events to `/functions/v1/exam-media/webhook` using the new key. No secrets are committed.

## Behavior

Live portal accounts use Supabase for scheduling, transitions and diagnostics; preview accounts retain isolated local data. Shared state refreshes every five seconds, with immediate refresh after writes and clearing when authentication changes. No local live-exam schedules are silently imported.

Private tables hold exams, diagnostics and issued media identities. Tables have RLS enabled and no browser grants; the authenticated RPC checks an active profile, current cohort teacher membership or admin authority for every operation. Students see only exams explicitly including them, only their own roster identity, and no staff log. Staff can search active portal students by name to add outside-cohort participants. Read-only audit accounts cannot mutate data or obtain credentials.

Scheduling validates distinct active students, 1–10 participants, 60/75/90 minutes and the configured resolution/frame rate. A database advisory lock serializes writes so concurrent clients cannot schedule more than three overlapping exams. Opening rooms also checks the global three-room limit. Opening preserves the scheduled end rather than extending it implicitly. Only scheduled exams can be edited; terminal states cannot reopen.

The server issues short-lived, room-specific credentials with a fixed authenticated identity. Students can publish camera video only and cannot subscribe or send data. Authorized staff can subscribe but cannot publish media or administer rooms. The provider receives opaque profile IDs, not student names or emails. There are no platform audio tracks or recordings.

The setup keeps the checked camera alive after notices and publishes it on the final step while the room is open. Room reconnection uses the SDK plus fresh-credential retries after failed/disconnected sessions. Camera constraints request the selected resolution/frame rate; actual delivery depends on the device/network. Spectators receive individually attached video feeds with arrival/stall indicators and expandable tiles. Polling and an authorization heartbeat react to closure/access changes; clients also enforce the server deadline.

Client camera, network and scoped runtime failures enter the staff log under the authenticated reporting identity. Failed reports are held in a bounded per-tab session outbox and retried under the same account, up to 30 days. Provider events are signature-verified and deduplicated by event ID; service failures are recorded separately. This is a structured event log, not a recording of arbitrary browser console text or full exception stacks. No tokens or raw request bodies are persisted in diagnostics.

## Expiry and revocation

`live-exam-expiry` runs every minute in Postgres. It ends overdue open exams and deletes expired records with cascading events/grants after 30 days. `live-exam-media-cleanup` checks every minute, calling the service with its private credential only when an exam is open or provider cleanup remains pending. Empty and scheduled-only systems no longer invoke the media function. Closed rooms remain queued for provider cleanup; issued identities (including disconnected users) are revoked with an explicit timestamp cutoff before room deletion. Open-room participants are reconciled against active account and membership records. Failed cleanup is retried and logged. Server removal therefore follows closure on the next job run, or later during provider outages; it is not an atomic database/provider operation.

The conditional command was deployed November 2 at approximately 11:19 Asia/Shanghai (`20261102031914_gate_idle_exam_media_cleanup.sql`). Both jobs remain active every minute. The 11:20 live run succeeded with **0 rows** for media dispatch while expiry still ran, with zero exams and no queued media HTTP request. The recording-shim test in `scripts/test-exam-cleanup-dispatch.mjs` covers idle/scheduled suppression, open-room reconciliation, either expiry order, pending retry, acknowledgement, multiple rooms, credentials and retained cadence. It does not verify real provider removal or a full active-exam lifecycle.

The current revocation implementation targets LiveKit Cloud. Moving to self-hosting requires reassessing cached-token revocation; a short token alone does not terminate a connected client.

## Rollout and verification boundaries

Confirmed by deployment responses/dashboard state: migrations applied, Edge Function active, three secret names saved, signed webhook listed, and both cron jobs enabled. Security advisors identify the deliberately restricted authenticated SECURITY DEFINER entry and policy-free private tables; browser access is explicitly revoked and authorization is performed inside the RPC. Existing unrelated advisories were not changed.

At the owner's request, no build, typecheck, lint, automated acceptance tests, or real phone/browser streaming trial was run. These deployment observations do not establish end-to-end camera reliability or performance. Frontend changes are committed locally; the application hosting deployment has not been published by this task. Review those changes before publishing through the repository's established deployment process.

The free LiveKit tier is connected without a billing upgrade. Its quota does not cover the requested full monthly usage, especially at 720p/1080p and with several staff spectators. Free access may stop at the provider quota. Zero running cost for the full workload remains unresolved; there is no unlimited-free guarantee.

Owner checks: schedule through live staff account, sign in as an invited student on a second device, prepare and publish a rear camera, spectate as another cohort teacher, verify outside-cohort denial, disconnect/reconnect the phone, close the exam and confirm provider removal, inspect/export diagnostics, check actual delivered resolution/FPS and billing usage. Do not use a preview login for this trial.
