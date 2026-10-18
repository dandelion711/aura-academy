# Personal lesson calendar subscriptions

Researched 18 October 2026. Feasibility research only; no application or database changes implemented and no calendar client integration tested.

## Recommendation

Provide an opt-in, private iCalendar subscription URL for each student. A single shared endpoint generates the student's current schedule when their calendar fetches it. We do not need separate hosted files, calendar accounts, or infrastructure per student.

This fits the requested direction: Aura controls lessons; an external calendar displays a read-only copy. Subscribing to a URL preserves the connection. Downloading and importing an `.ics` file produces a snapshot that will not keep updating. [Microsoft explains the distinction](https://support.microsoft.com/en-us/outlook/import-or-subscribe-to-a-calendar-in-outlook-com-or-outlook-on-the-web).

Automatic updates are feasible, but refresh timing belongs to the calendar client/provider. Keep existing in-app notices and push notifications for urgent changes.

## Calendar support

| Calendar | Subscription setup | Refresh implications |
| --- | --- | --- |
| Apple Calendar on iPhone/iPad | Calendars → Add Calendar → Add Subscription Calendar; paste the feed URL. Choosing iCloud makes the subscription available across Apple devices using the same Apple Account. | Supported, but the reviewed Apple documentation provides no guaranteed iPhone refresh interval. |
| Apple Calendar on Mac | File → New Calendar Subscription; paste the feed URL. Choose iCloud for use across devices. | Get Info → Auto-refresh lets the user select a refresh option; manual refresh is also available. |
| Google Calendar | On a computer, Other calendars → From URL. The feed must be fetchable without an interactive login. | Do not promise a specific refresh interval. Google's reviewed help page does not specify one. Initial URL subscription is unavailable in its mobile apps. |
| Outlook.com / Outlook on the web | Add calendar → Subscribe from web. | Microsoft explicitly warns updates can take more than 24 hours. |

Sources: [Apple subscription setup](https://support.apple.com/en-us/102301), [Apple Mac refresh controls](https://support.apple.com/guide/calendar/refresh-calendars-icl1024/mac), [Google subscription setup](https://support.google.com/calendar/answer/37100?hl=en), [Outlook subscription setup](https://support.microsoft.com/en-us/outlook/import-or-subscribe-to-a-calendar-in-outlook-com-or-outlook-on-the-web). Apple describes external subscriptions as [read-only calendars](https://support.apple.com/en-gb/guide/iphone/iph3d1110d4/ios).

Google calls URL calendars public: for our design this means accessible to its fetcher with the complete secret URL, rather than listed publicly. That tokenized URL flow needs an interoperability test before Google support is claimed.

## Fit with this application

The required schedule data and stable identities already exist:

- `src/lib/schedule.ts` models lesson IDs, start instants, durations, statuses, schedule exceptions, and course time zones.
- `src/lib/course-platform/domain.ts` preserves session identities during supported timetable changes and tracks cancelled sessions. Moving a lesson must preserve its calendar UID; a separate replacement lesson should have its own UID.
- `src/lib/course-platform/portal-adapter.ts` implements `participates()` and `portalLessons()`. Eligibility includes enrollment date ranges and pause periods, plus attendance history. `StudentPortal.tsx` uses `integrateStudent()` to display this course-derived timetable.
- `supabase/migrations/20260913130313_preserve_course_projection_hooks.sql` keeps course records and the portal projection in the same transaction, preserving mapped lesson UUIDs.
- `supabase/config.toml` already contains functions using application-controlled credentials with platform JWT verification disabled.

The feed must match the current student timetable. Joining all `lessons` to an enrollment with `status = 'active'` is insufficient: it loses the date and pause rules. Prefer a server-side, student-scoped reader that shares the course eligibility rules and maps stable session identities. The projected lesson rows are useful for meeting URLs and identities, but are not by themselves the full eligibility rule. Confirm whether legacy cohorts must also be included during implementation.

Do not independently expand weekly rules in the exporter. Export the actual generated sessions, including exceptions and replacements, so calendars agree with Aura. Confirm the generation horizon: the legacy schedule planner uses a rolling 90-day fallback for open-ended cohorts; the feed cannot export ungenerated lessons without an explicit extension to that process.

## Proposed backend

1. An authenticated operation creates a feed credential for the current student. A protected database record stores the owner, a hash of a cryptographically random token (for example, 32 random bytes), creation time, and revocation state. Only the owner can create, rotate, or revoke their feed. Issue credentials on demand.
2. A GET endpoint accepts the long-lived token in a URL such as `https://calendar.example.com/feeds/<secret>.ics`. The example hostname is illustrative. Validate the credential and current account access before any privileged schedule read; derive the student ID from the credential, never a caller-supplied student ID.
3. Read the eligible schedule and generate a complete iCalendar response with `Content-Type: text/calendar; charset=utf-8`. One endpoint serves every student. Keep the public hostname stable across deployments.
4. Return fresh data or use a short, private cache with content-based ETags. Authenticate before returning `304`. Cache keys and invalidation must include student identity, memberships/pauses, lesson changes, and revocation. Start without shared CDN caching.
5. Expose owner-controlled rotation/revocation. With hash-only storage, the original token cannot be recovered later; show it when issued and rotate to obtain another link, or deliberately choose an encrypted recovery design. Rotating a URL requires resubscribing clients.

A Supabase Edge Function is a natural fit with the existing backend. Its feed endpoint would use `verify_jwt = false` because calendar fetchers cannot depend on an Aura browser session or send the app's rotating JWT. The handler must perform its own feed-token authorization; token management still requires normal authenticated ownership checks. [Supabase documents endpoints without Authorization headers](https://supabase.com/docs/guides/functions/auth-headers). Context7 was used to verify this configuration.

The link is a bearer credential: anyone possessing it can read that schedule, including a calendar provider fetching on the student's behalf. Do not include tokens in analytics or application logs; configure infrastructure log redaction where possible. Use HTTPS, export only necessary schedule details, and prefer a login-protected lesson link over a meeting URL containing access credentials. Revocation prevents future authorized retrieval; it cannot erase copies already cached in calendars.

## Event updates and deletions

Use one `VEVENT` per generated lesson. Derive a stable UID from its persistent mapped lesson identity, independent of its start time. Export UTC start/end instants so calendar apps can display local time correctly. Persist a modification timestamp and monotonically increasing event revision when exported content changes, including relevant course/subject details. Do not assign a new UID or revision on each fetch. Follow [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545.html) for UID, timestamps, sequence, escaping, and UTF-8 line folding.

| Aura change | Export behavior |
| --- | --- |
| Add a lesson | Include a new event with a new UID. |
| Move or edit a lesson | Update the existing UID and revision. |
| Cancel or delete a lesson | Remove it from the complete active-event snapshot; verify removal on each supported client. Test cancelled-event tombstones if a client requires them. |
| Cancel and create a replacement | Remove the original active event and add the replacement with its own identity. |
| Change enrollment or pause dates | Recompute the student's eligible events. |

Deletion reconciliation is a client interoperability requirement, not a guarantee supplied by the iCalendar file format. Do not use whole-calendar `METHOD:CANCEL` as a substitute for removing one subscribed event. If tombstones are needed, preserve deleted-event identity and revision server-side and test whether clients hide or display cancelled entries.

An optional `REFRESH-INTERVAL` is only a polling suggestion; it cannot force timely delivery. [RFC 7986 defines it as a suggested minimum interval](https://www.rfc-editor.org/rfc/rfc7986.html#section-5.7).

Start with a defined, complete teaching-term snapshot where practical; any rolling window needs explicit retention rules. In particular, moving a previously exported lesson outside the window must not leave its old event behind. Return a server error on schedule-read failure, never a successful empty calendar that could remove valid events.

## Verification before release

Build a narrow prototype and subscribe with a real iPhone and Mac first. Measure observed refresh latency and check create, move, edit, delete, cancellation, restoration, replacement, repeated refresh without duplicates, time-zone changes, and DST. Repeat key lifecycle cases in Google Calendar and Outlook before declaring support.

Verify two students with different memberships cannot obtain each other's events; include pauses, enrollment boundaries, account deactivation, credential rotation, revocation, cache isolation, and read failures. Test that an existing subscription continues updating after the student signs out of Aura.

A passing parser/unit test does not establish client refresh or deletion behavior. Device/provider testing is the remaining evidence needed to turn this recommendation into a supported feature.
