# PWA installation and login persistence

Investigated and implemented 13 October 2026. Implementation status is recorded first; the original investigation follows. The frontend release has not been published.

## Implementation status

- Added `/api/pwa-handoff`, a same-origin cookie bridge with POST/origin validation and uncached responses. The app server uses the existing publishable key; privileged Auth operations stay in the Supabase Edge Function.
- Deployed `pwa-session-handoff` version 2 and applied migrations `20261013102355_pwa_session_handoff` and `20261013103007_pwa_handoff_logout_hardening` to Aura University (`vwazzlonsewdakxmqirg`). The local migration versions match the hosted history.
- Apple installation invitations/instructions wait for preparation and a second request proving the HttpOnly cookie was saved. Chromium retains its existing shared-store flow.
- A new installed store exchanges the copied, 24-hour credential for an independent session. The original student/teacher login link is not redeemed again. Existing local sessions take priority, and ordinary browser windows do not redeem the installation cookie.
- Claims are atomic and bound to a client-generated retry secret. Encrypted receipts allow recovery of the same session for 15 minutes after a lost response. Minting retries have a lease and a three-attempt limit; unsuccessful/cancelled completion revokes the orphan session. The cookie is acknowledged only after `setSession` succeeds.
- Logout invalidates the source's pending grants and its current cookie, including after account credential verification changes the SDK session. Cookie possession can invalidate only that cookie's grant even when the expired source cannot refresh. Local logout preserves an already-established independent PWA session. Offline revocation still requires a connection to reach the server.
- The startup defect was reproduced with the real SDK: HTTP 503 refresh failure left credentials stored but emitted `INITIAL_SESSION(null)`. Explicit restoration now distinguishes failure from missing credentials. The portal retains a recovery screen, retries on visibility/reconnect and after the SDK cooldown, and offers an explicit alternative sign-in action. Cancellation/remount tests prevent stale results from replacing another account or misclassifying a cancelled restoration as missing credentials.

Hosted checks confirmed RLS, backend-only table/RPC access, rejection of nonexistent sessions and unauthenticated issuance, and a deployed endpoint returning `missing` for a forged credential. Security advisors report no findings for the handoff objects. Cloudflare and Yandex builds, TypeScript, focused auth tests, SQL tests, and a real-SDK outage/reconnect check passed; device installation copying remains a native Safari acceptance check.

Final verification: `npm test` passed 432 tests; `npm run test:db` passed 816 assertions across 25 files, including 30 handoff assertions. The focused auth suite passed 37 tests. The real-SDK check reproduced the initial outage, advanced past its failure cooldown, and restored the account with 9 refresh requests and no password login or installation-ticket redemption. Changed-source lint has no errors and two existing provider export warnings. Local HTTP checks confirmed missing-cookie handling and cross-origin rejection; live endpoint checks confirmed unauthorized issuance rejection and credential invalidation. Neither the browser-facing bundle nor deployment needs a service-role key.

Hosted Auth session policy remains **unverified and unchanged**. The connector does not expose Auth configuration, the dashboard is signed out, and the CLI reports that no Management API access token is available. Verify the three session settings below before claiming indefinite hosted lifetime.

This implementation targets newly created installations on browsers that copy cookies. Previously installed empty Apple stores and older/non-copying browsers still need an initial sign-in. An explicit pairing interface is not included. Accounts with verified MFA factors are excluded from automatic session minting so installation cannot lower their authentication assurance.

## Finding

We can eliminate the second login on supported installations and keep the installed app signed in without a scheduled expiry. The current app already persists and refreshes sessions. It does not transfer authentication into a new, isolated installation.

An absolute promise that users will never need to sign in again is not possible: deliberate logout, revoked sessions, account security changes, cleared device data, and platform storage policies still apply. The appropriate target is **no second login during supported installation, and no routine or inactivity-driven logout afterward**.

## Evidence in this app

| Area | Current behavior | Consequence |
| --- | --- | --- |
| `src/lib/supabase.ts:19` | `persistSession: true`, `autoRefreshToken: true`, default SDK localStorage | Reloads can restore a saved session, but an isolated installation has no copy. |
| `public/manifest.webmanifest` | Stable app ID `/`, start URL `/portal`, standalone mode | A new installation opens the portal; it does not reopen or redeem the original sign-in fragment. |
| `src/components/pwa/PwaUi.tsx` | Offers installation as soon as an authenticated account reaches the overview | Nothing prepares authentication in the new app before the invitation appears. |
| `src/context/AuthProvider.tsx:96` | Restores through `INITIAL_SESSION`; rechecks on visibility, pageshow, and reconnect | There is no cookie/bootstrap restoration step. |
| `src/context/PwaProvider.tsx:274` | Requests persistent storage for signed-in installed apps | Already reduces routine eviction when the browser grants persistence. |
| `src/context/AuthProvider.tsx` | Explicit sign-out uses local scope | Preserves separate sessions on other devices. A shared browser/PWA store remains one session. |
| `supabase/functions/student-login-link/handler.ts` | Consumes the student link before minting a session | Reusing the original link in the installed app correctly fails. |
| `src/lib/domain-redirect.ts` | Browser tabs on the old Workers domain redirect to `aura-academy.uk`; installed windows stay on their original domain | Old and new origins cannot share credentials. Keep new installations on the canonical HTTPS origin. |

## Platform behavior

Safari 17.2 added cookie copying when adding a website to the iOS/iPadOS Home Screen. Safari on macOS Sonoma also copies cookies into a newly created Dock web app, but does not copy localStorage. Subsequent browser and installed-app stores are independent. This explains why saving this app's session in localStorage is insufficient for Apple installation. These are documented platform capabilities, not a device reproduction of the reported incident. [Apple release notes](https://developer.apple.com/documentation/safari-release-notes/safari-17_2-release-notes), [WebKit documentation](https://webkit.org/blog/14445/webkit-features-in-safari-17-0/).

Android installations can reuse the browser's app instance/storage. Verify the same browser profile and origin before treating an Android second login as the Apple isolation issue. Other iOS browsers and embedded browsers need their own device checks; Safari's documented cookie copying does not establish universal support. [Google installation guide](https://web.dev/learn/pwa/installation).

## Recommended implementation

Retain the current Supabase client persistence. Add a **server-issued installation credential in a first-party cookie**, exchanged for a separate Supabase session in the new installation. This is a proposed design, not an existing Supabase feature.

1. After successful live login, call a same-origin server endpoint using the current access token. Validate the actual Auth user, live source session, and active account. Issue an unguessable installation credential; store its hash, owner, source session, expiry, and redemption state server-side. Set a host-only `Secure; HttpOnly; SameSite=Lax; Path=/` cookie on the app's origin. A Supabase-domain cookie will not solve the app-origin transfer.
2. Prepare that credential **before** showing the installation invitation or opening manual installation instructions. Refresh an expired/used credential when the signed-in browser prepares another installation. Handle cookie-blocked/failed preparation explicitly. Keep native install API calls synchronous within their eventual click so preparation does not consume user activation.
3. On installed startup, restore an existing local session first. If absent, attempt the cookie exchange before declaring the user signed out. The server atomically claims the credential, revalidates source session/account access, and mints a **new session for the same account**. The app saves the returned token pair through `auth.setSession`, loads the active profile, then opens the portal.
4. Use a bounded installation window, for example 24 hours, for the bootstrap credential; this is separate from the installed session's lifetime. Clear the consumed cookie in the installed app. Explicit source logout/account switching must invalidate pending credentials server-side, not just erase the browser's cookie, since an installed app may already have a copy.
5. Make exchange retries safe. A connection loss after redemption must not strand the user. Bind a brief encrypted redemption receipt to a client-generated retry secret stored only in the redeeming app. Permit that app to retrieve the same minted session after a lost response; reject a different client. Never mint unlimited sessions by replaying a copied cookie. Cover crash recovery and cleanup.

The existing student-link function demonstrates server-side session minting with `generateLink` followed by `verifyOtp`. It can inform implementation, but its public link-redemption endpoint must not become a general account impersonation endpoint. Bind the install credential to the authenticated issuer's account, handle roles/MFA explicitly, and keep privileged credentials on the server.

Use same-origin POST endpoints with origin/CSRF checks, request limits, and `Cache-Control: no-store`. Exclude bootstrap requests/responses from service-worker caching and logs containing credentials. Keep tokens out of the manifest, URLs, analytics, and static assets.

On older Apple systems or browsers that do not copy cookies, automatic transfer has no guaranteed channel. Offer an explicit pairing flow authorized by the existing signed-in browser, with expiring, rate-limited codes and account confirmation. Already-installed isolated apps also need this fallback; cookie copying happens at creation, not during later updates.

## Why not just copy the current session into cookies?

Two independent stores would then rotate the same refresh-token chain. If the browser advances it several times while the PWA is closed, the PWA can later submit an old ancestor token and trigger reuse detection, terminating the session. The short reuse interval and current-parent exception do not cover arbitrary stale copies. This consequence follows from Supabase's documented rotation rules. A separate session avoids that conflict; disabling reuse protection does not. [Supabase sessions](https://supabase.com/docs/guides/auth/sessions).

## Long-term persistence and startup reliability

Verify these hosted settings for project `vwazzlonsewdakxmqirg`: no time-box, no inactivity timeout, and single-session enforcement disabled. Keep normal short-lived access tokens and refresh rotation. Session lifetime is controlled by the refresh session rather than a months-long access token. [Supabase sessions](https://supabase.com/docs/guides/auth/sessions).

The connector confirmed this workspace's Aura University project, but does not expose Auth configuration. Opening its Sessions dashboard redirected to dashboard sign-in. **The live settings remain unverified.** The local `supabase/config.toml` contains function settings, not hosted session policy.

There is also a source-confirmed startup gap: the installed Auth SDK can emit `INITIAL_SESSION` with null after a retryable refresh failure without deleting saved credentials (`GoTrueClient._emitInitialSession`). `createAuthSession.handleEvent` treats any null session as signed out, and `/portal` navigates to `/login`. Thus an offline launch with an expired token can look logged out even though the refresh token remains stored. This path needs a recoverable startup state distinguishing temporarily unavailable restoration from a truly missing/revoked session. Keep it visible during recovery and retry on reconnect; continue denying protected data until authentication succeeds.

Persistent storage already has an implementation here; retain it. A grant protects against automatic eviction, but users retain control over clearing their data. [WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/).

## Verification and acceptance

Ran the existing auth-session, PWA-install, and domain-redirect unit suites: **56 passed, 0 failed**. These validate current behavior; they do not establish native installation transfer. The existing browser auth fixture simulates a month-old JWT with retained storage and a synthetic successful refresh response. It does not test actual Apple storage copying or production session policy.

Before release, verify Safari Home Screen and macOS Dock installation with password and one-time-link login; the link is redeemed only once and the PWA receives a different session ID. Advance browser refreshes several times while the PWA remains closed, then reopen both. Check a long-idle/expired-token launch, offline launch followed by reconnect, logout/account switching, revoked source session, cookie blocking, duplicate redemption, lost exchange responses, reinstall, and two different accounts. Android/desktop Chromium installation must preserve its existing shared-store behavior. Test actual supported devices; user-agent emulation cannot prove cookie transfer.
