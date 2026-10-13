# macOS Safari Dock login-transfer failure — October 14, 2026

## Report and diagnosis

The user signed in as the Jim Oliver test account with a teacher-generated one-time link in Safari, deleted the previous Aura PWA, and added a fresh app to the Dock. The app opened at the login page.

The live website is missing the previously implemented frontend/server handoff release:

- `POST https://aura-academy.uk/api/pwa-handoff` returns HTTP 404 with an HTML response.
- The live login entry bundle, `/assets/index-CGzygLbW.js`, contains neither `/api/pwa-handoff` nor `aura-pwa-handoff-retry`.
- The current Safari page at `https://aura-academy.uk/portal` shows the old Add to Dock guide, with no sign-in preparation gate.
- A read-only database check found Jim Oliver active with live Auth sessions and no verified MFA factors, but zero rows in `private.pwa_session_handoffs` for the account. There was no prepared grant to copy or redeem.
- Cloudflare's latest active release at inspection was version `5e3ea9f7-9721-4c72-96cf-19cc3039351a`, tagged `cohort-access-groups`, created October 13 at 10:37 UTC. The matching PWA implementation was committed later in `105911e`.

The evidence establishes a release gap before any native transfer attempt. It does not establish a macOS 27 cookie-copying regression. The Supabase handoff function and migrations were already deployed; the missing component is the matching website client and same-origin server route.

Apple documents that Add to Dock initially copies website cookies, while localStorage is not copied. Aura's SDK login is in localStorage. The new route prepares a bounded HttpOnly cookie before installation so the new app can obtain its own session. Without that deployed route/client, a fresh Dock app necessarily lacks the browser's SDK login. Sources: [WebKit Safari 17.0](https://webkit.org/blog/14445/webkit-features-in-safari-17-0/) and [WebKit Safari 17.2](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/).

## Prepared release and regression check

A managed worktree at `/Users/aroslavdolzenkov/.codex/worktrees/pwa-macos-release/aura-university-sol` is pinned to committed release `105911e`. Current uncommitted login-layout and other ongoing workspace changes are excluded. This committed release also contains previously committed portal enhancements; it is not a PWA-only diff against production.

Added `scripts/verify-pwa-handoff-deployment.mjs` and `npm run verify:pwa:deployment -- SITE_ORIGIN`. This read-only smoke check needs no account credentials. It verifies:

1. The same-origin POST route responds with JSON, `no-store`, and `missing` when no transfer cookie is supplied.
2. Unauthenticated preparation reaches the deployed protected backend and returns HTTP 401.
3. Cross-origin requests are rejected.
4. The manifest launches `/portal` in standalone mode.
5. The actual linked browser entry bundle includes the handoff endpoint and restoration code.

The check reproduces the current live failure (`404 !== 200`). It prevents treating a successful homepage request or a backend-only deployment as proof that browser-to-PWA login transfer is deployed.

Validation: 447 unit tests, 97 focused auth/install tests, 30 handoff SQL assertions, real SDK outage recovery, TypeScript and the Cloudflare production build passed. The packaged Worker passed the new release check at `http://127.0.0.1:8791`, including a protected response from the deployed Auth handoff function. Cloudflare deployment dry run passed (60 modules, 89 browser assets); changed-script ESLint and diff checks passed. Native Add to Dock transfer still requires a post-deployment acceptance test; neither API smoke checks nor synthetic SDK tests certify native cookie copying.

## Retest after the website release

1. Keep the already authenticated Safari tab at `https://aura-academy.uk/portal` and reload it to load the new website release. A fresh one-time link is unnecessary if that browser login remains valid.
2. Open App settings. Allow sign-in preparation to finish; if the endpoint or cookie fails, the new guide shows an error and retry rather than presenting installation steps as ready.
3. Remove the failed test Dock app and add a fresh Aura app from this same Safari tab after preparation. An already-created app does not retroactively receive Safari's new cookie.
4. Open the new app. Verify Jim Oliver's portal appears, a handoff row completed with a distinct target session, and closing/reopening the app retains the session.
5. Confirm the live release check passes against `https://aura-academy.uk`.

No website release was activated during this diagnosis. Publishing the prepared committed release is the remaining production action. The recorded current Cloudflare version is the rollback target. Hosted Auth session-limit settings remain unverified; this report addresses initial installation transfer, not an unconditional guarantee against future session revocation or deleted website data.
