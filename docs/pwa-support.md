# Aura Academy PWA

Aura can run as an installable web app on iOS/iPadOS and Android. The same
React/TanStack app serves browser and installed users; there is no native app-store
binary. Website changes are local until published. The Aura University Supabase
push database, sender and encrypted Vault configuration were activated on October 4, 2026. The local public build key matches the sender; real-device delivery still
requires installing the secure app and choosing **Yes**.

## What ships

- Stable manifest identity, standalone launch into `/portal`, home-screen icons,
  maskable Android icon, Apple touch icon, and learning-center/certificate shortcuts.
- A single **Install Aura** action uses the capability-detected Web Install API
  when available, with `beforeinstallprompt` retained as the legacy path. A technical
  Web Install failure preserves that prompt for the next click; cancellation is a
  dismissal, and overlapping clicks share one install request. No OS install prompt
  opens automatically. Accepted legacy prompts wait for `appinstalled` before
  reporting installed status; successful Web Install calls confirm installation.
- Numbered, icon-supported instructions cover Safari on iPhone/iPad and Mac,
  other supported iOS browsers (16.4+), older iOS browser fallbacks, Samsung Internet,
  Firefox and other Android browsers, desktop Chromium and Edge, and Firefox on
  Windows (143+, or 150+ for Microsoft Store installs). Unsupported browsers and
  embedded browsers including social apps, Google app, and WebViews have an escape
  route with a **Copy Aura link** action and selectable text if clipboard access fails.
  Shared links use `/portal` without account-specific query parameters.
  Instructions are selected automatically for the current browser and device.
  Private browsing and shortcut limitations are explained. English and
  Russian guides live inside the existing accessible settings dialog.
  Installed-mode detection follows standalone, fullscreen, minimal-ui and window
  controls overlay display changes, Apple's standalone flag, and restored pages.
  The [pwa-install library](https://github.com/khmyznikov/pwa-install) informs the
  capability and fallback handling; Aura retains its existing localized settings
  interface and one prompt owner.
- A floating **Add Aura to Home Screen** invitation on the signed-in Overview in
  supported browsers, with a full-width mascot image, **Add**, **Not now**, and
  **Don’t show again**. Add uses the captured native install prompt or opens the
  existing App settings installation guide. Not now lasts for the browser session;
  Don’t show again is saved for the current account on this device. Installed apps,
  preview accounts, insecure pages, and open settings dialogs suppress the invitation.
- A single **Settings** entry opens a choice of **App settings** and **Account settings**.
  It is available in the portal sidebar, mobile navigation and account menu, plus the
  certificate header. Login has only the language selector. There is no floating
  bottom-right settings control.
  English and Russian copy follow the existing language preference.
- The service worker is shared by Cloudflare and Yandex builds. Production caches
  the offline screen, icons, manifest, and visited build-generated JS/CSS/font files.
  Fixed-name resources come from the active release. Previously visited immutable
  chunks can be read from retained Aura caches, while new cache writes run in the
  background without delaying the page's network responses.
  Secure local development uses the same push handlers without intercepting requests,
  caching HMR modules or offering an offline replica of Vite.
- A connection notice in the open app and a self-contained offline recovery screen
  for failed navigations. Retry preserves the requested route. Reconnection does
  not silently reload a form.
- Release detection on registration, when returning to a visible app, and when
  connectivity returns (checks are throttled to one per hour). A new release waits
  silently in installed apps, then applies automatically on the next launch or
  return from the background. Detecting an update or reconnecting during the current
  session does not reload the app. Browser tabs show no update notices or dialogs;
  a normal online reload fetches the latest page and its build-generated assets.
  The waiting worker can activate once all clients of the old worker close.
  Other tabs are not forcibly reloaded.
  Two previous public-asset caches are retained for existing tabs.
- Settings, account forms, and invitation interfaces load when needed. Dismissed
  invitations do not load their interface chunks. The Home Screen invitation uses
  responsive WebP images for 1×, 2×, and 3× displays.
- Public push-key discovery retries while online until the key is available.
  An unchanged subscription registers once per reconnect; overlapping identical
  reconciliation shares a pending operation, and failed writes remain retryable.
- Safe-area padding, dynamic viewport sizing, virtual-keyboard-aware dialogs, and
  16px mobile form controls to avoid Safari's automatic input zoom. User zoom stays
  enabled. New actions have at least 44px touch targets and accessible labels.
- Optional device push for active inbox notices (announcements, monthly reports,
  homework alerts, payment reminders and receipts/refunds, teacher evaluation requests,
  certificates issued, exam results, short-notice 48h schedule changes/assignments,
  teacher attendance digests, and teacher earnings). Retired course-update
  notifications stay retired.
- Non-Apple browsers (desktop and Android) can be offered the bottom-right Overview
  notification invitation without requiring Home Screen installation, while iOS/iPadOS
  (16.4+) still requires Home Screen installation first. **Yes** requests OS
  permission directly from the click; **No** dismisses it for that browsing session.
  **Don’t ask again** persists per account and origin, and does not prevent manually
  enabling notifications in App settings. The supplied notification mascot appears on
  the left with the text on the right, using GSAP with reduced-motion support.
  There are no automatic permission requests on launch, login, install or navigation.
- Permission, browser capability, service-worker preparation, HTTPS requirements and
  school push configuration are reported separately. A granted permission is shown
  even when school delivery credentials have not been deployed.
- Privacy-safe localized category text (EN/RU/ZH) on lock-screen notifications, an
  authenticated destination inside `/portal`, and app-icon badging reconciled to the
  unread inbox count after explicit opt-in. Permission alone does not trigger badge
  API calls; startup without a subscription does not send a clear-notifications
  message to the worker.

## Custom domain transition

Browser visits to `aura-academy.yaroslav-dolzhenkov.workers.dev` redirect to
`https://aura-academy.uk`, preserving the path, query string, and fragment (including
one-time sign-in links). The first inline script in the server-rendered head runs
synchronously, before stylesheets and application scripts, without waiting for hydration.

Installed app windows stay on their existing origin, using the display-mode media
query and Apple's standalone flag; Android app referrers also bypass the redirect.
A regular browser tab redirects even when the PWA is installed on the device.
The destination, local development, and preview hosts are unaffected. Keep the
original Worker host available and serving the app, manifest, and service worker;
an unconditional Cloudflare redirect would bypass the PWA check.

## Offline contract

Offline support is recovery and safe public-asset caching. It is **not** a local
replica of school records. Authenticated HTML, API responses, credentials, grades,
financial records, and report snapshots are not placed in Cache Storage. Existing
Supabase Auth session storage continues to work as before; it is separate from the
PWA cache. Information already displayed can remain in React memory until the page
is closed or reloaded.

Attendance, grading, homework, payments, and schedule edits still need a successful
server request. There is no deferred mutation queue or automatic replay. This avoids
presenting offline work as saved and avoids conflicting academic/financial changes.
Certificate files explicitly downloaded by the user remain normal device files.

The first visit needs a connection to install the service worker. Private account
screens cannot be launched offline; the recovery screen is shown instead. A genuine
online HTTP error preserves its status instead of masquerading as offline mode.

## Long-lived installed sessions

### Authentication during installation

On supported Apple installations, Aura prepares a first-party HttpOnly cookie
before offering installation and verifies that the browser saved it. The installed
app exchanges the copied credential at `/api/pwa-handoff` for a separate Supabase
session before declaring the account signed out. It does not redeem the original
one-time sign-in link again or share a rotating refresh-token chain with Safari.
The installation credential expires after 24 hours; that is separate from the
installed session lifetime. A lost response can recover the same session through
a client-bound, encrypted receipt for 15 minutes. Normal browser windows and
already authenticated installed windows keep their current session.

The same-origin server route uses the configured Supabase URL/publishable key;
no additional privileged secret is needed in Cloudflare or Yandex. Its backend is
the deployed `pwa-session-handoff` function and the two `pwa_*handoff*` migrations.
POST/origin checks and `Cache-Control: no-store` protect cookie exchanges. The
service worker already bypasses non-GET requests; credentials never enter its cache.

For deployment, publish the frontend/server build together so the route and client
are present on the same HTTPS origin. The Supabase migrations and function are
already deployed. `npm run test:pwa:auth` checks auth/cookie behavior, database
authorization and claims, and real-SDK recovery after an outage and cooldown.
Validate native Safari Home Screen/Dock copying on supported devices before
promising seamless installation. Empty pre-existing installations, older browsers
without cookie copying, and accounts with verified MFA need an initial sign-in.

Startup now keeps a recoverable screen if token refresh is temporarily unavailable
instead of navigating to the login form. Reconnection and a bounded delayed retry
recover the saved session; missing/revoked credentials still require sign-in.

### Persistence after installation

Supabase Auth already persists its rotating refresh token in localStorage, with
`persistSession` and `autoRefreshToken` enabled. It imposes no client-side lifetime
limit. Returning to a visible app, restoring a page, or reconnecting checks the
saved session under the SDK's lock and retries a temporarily unavailable profile.
A transient network failure never causes an application-initiated logout. Explicit
sign-out/preview switching uses `scope: "local"` to preserve sessions on other devices.
An installed, signed-in app asks StorageManager for persistent storage when supported;
this protects against routine eviction where the browser grants it. No token is
copied into the service-worker cache and passwords are never saved by the app.

[Supabase sessions](https://supabase.com/docs/guides/auth/sessions) last indefinitely
by default. For this deployment, leave **Time-box user sessions** and **Inactivity
timeout** unset and **Single session per user** disabled in Auth → Sessions. These
hosted settings have not been changed or verified by this local implementation.
Keep the normal short-lived JWT and refresh-token rotation enabled. Revocation,
password/security changes, explicitly clearing app data or uninstalling can still
require sign-in. Browser and installed-app storage may be separate; use one stable
origin rather than alternating localhost, a LAN IP and a production domain.

## Local Mac and iPhone testing

`http://localhost:8080` is a trustworthy local origin: Vite now serves `/sw.js` and
registers the development worker. An allowed notification permission is recognized
independently of whether the school has configured delivery. The public VAPID key,
backend migration, sender and scheduler described below are still required for actual
school alerts. A permission prompt alone does not activate delivery.

`http://192.168.1.7:8080` is **not** a secure context. Installing its icon does not
unlock the service-worker/Push APIs. On iPhone, open an installed Home Screen web app
from a **trusted HTTPS** origin, then click **Yes** on Overview (iOS/iPadOS 16.4+).
The simplest device test is the deployed HTTPS site. For local development, Vite
accepts certificate paths exported as `AURA_HTTPS_CERT` and `AURA_HTTPS_KEY`:

```sh
# With mkcert installed; update the address if the Mac's LAN address changes.
mkdir -p .pwa-local
mkcert -install
mkcert -cert-file .pwa-local/aura.pem -key-file .pwa-local/aura-key.pem localhost 127.0.0.1 ::1 192.168.1.7
AURA_HTTPS_CERT="$PWD/.pwa-local/aura.pem" AURA_HTTPS_KEY="$PWD/.pwa-local/aura-key.pem" npm run dev -- --host 0.0.0.0 --port 8080 --strictPort
```

Stop the existing server on that port before starting TLS. The local CA must also be
installed and fully trusted on the iPhone: transfer only `rootCA.pem` from `mkcert
-CAROOT` (never its private key), then follow [Apple's certificate trust instructions](https://support.apple.com/en-us/102390).
Open `https://192.168.1.7:8080` without a certificate warning and add that HTTPS page
to the Home Screen. The old HTTP installation has a different origin and must be
replaced; the HTTPS app needs its own initial sign-in and permission. The certificate
and key directory is ignored by Git. The app never suppresses TLS validation.

## Push architecture and privacy

`web_push_subscriptions` contains up to ten devices per active account. RLS permits
users to read and remove only their own devices. Registration runs through an
identity-checked RPC, validates push-provider endpoints and key sizes, and rejects
cross-account endpoint takeover. Client operations are serialized. Unsubscribe runs
before logout/preview switching, closes displayed notifications, and clears the
badge. Browser-side removal still works when the backend is unreachable.

A notification trigger creates recipient/device jobs in a private outbox in the
same database transaction as an inbox notice. Enabling a new device does not replay
historical notices. A minute-based Cron invocation includes an idle guard that skips
the HTTP call when `private.web_push_jobs` has no ready jobs; when work is ready, it
claims bounded batches of 25 with `SKIP LOCKED`, distinct leases, five-minute crash
recovery, and exponential retry. The sender rechecks account activity, device ownership,
and notice read/resolved state immediately before sending. Delivery is at least once:
a crash after a push service accepts a message but before its acknowledgement can cause
a retry. A stable browser notification tag replaces an existing display of that notice.

HTTP 404/410 prune expired endpoints. Transient failures retry up to five attempts;
other permanent failures stop immediately. Pending work older than a day is skipped;
completed jobs older than seven days are removed during delivery runs. Push-service
acceptance does not prove that the device displayed or read a notification.

Payloads contain a notification identity, device endpoint, locale, and allowed
portal target fields, encrypted by the Web Push library. The operating-system
notification displays only the school name and privacy-safe localized category text
(EN/RU/ZH) with zero PII—never grades, payment details, titles, or student names.
Notification destinations are restricted to the app's own `/portal` route, using
`notice=<id>` (and `OPEN_NOTIFICATION` with `notificationId` for active clients) to
mark the tapped notice read. Opening an already-active tab asks the user before
navigating away only when a dialog or form is open. Authorization remains in the
existing portal and RLS.

The sender accepts only a private scheduler token and makes external requests only
to FCM, Apple Push, and Mozilla Push hosts. It has no browser-facing CORS endpoint.
Other push providers require an explicit allowlist change in both SQL and the
sender policy. Logs omit account IDs, endpoints, keys, and notification contents.

## Activate on production

Use one stable HTTPS origin per installed app. Cloudflare and Yandex installations
are distinct browser applications and subscriptions, even when they share a backend.
A PWA does not solve network reachability problems to the website or backend.

1. Generate credentials **once**, using a real school contact:

   ```sh
   npm run pwa:keys -- mailto:support@aura-academy.uk
   ```

   This creates ignored `.env.push.local` with mode 0600, refuses to overwrite it,
   and prints only the public build variable. Back up the private file securely;
   do not commit it. Keep VAPID keys stable; rotating them requires resubscription.

2. Apply `20261004100943_pwa_web_push.sql` through the normal reviewed migration
   process, followed by `20261004101504_web_push_vault_configuration.sql`.
   They add tables, RPCs, the inbox trigger, a server-only configuration getter, and
   an initially idle Cron job.
   Verify existing migrations are synchronized before pushing; do not blindly apply
   unrelated pending migrations to production.

3. Configure the sender using either function environment secrets or encrypted
   Vault. The active project uses Vault, with these five names:
   - `aura_web_push_public_key` = `WEB_PUSH_PUBLIC_KEY`
   - `aura_web_push_private_key` = `WEB_PUSH_PRIVATE_KEY`
   - `aura_web_push_subject` = `WEB_PUSH_SUBJECT`
   - `aura_web_push_job_token` = `WEB_PUSH_JOB_TOKEN`
   - `aura_web_push_project_url` = the project's HTTPS API URL

   Create/update them through a privileged setup process. Keep real secret values
   out of documentation, source control and console output. The sender loads them
   through `get_web_push_configuration()`, which denies `PUBLIC`, `anon` and
   `authenticated` and grants execution only to `service_role`. It caches complete
   Vault configuration for up to 60 seconds. Private jobs have no browser RLS policy;
   registration is intentionally an identity-checking definer RPC. Security advisors
   report those intentional server-only and registration boundaries.

   Alternatively, upload function environment credentials (a complete environment
   configuration takes precedence over Vault) and deploy the new function:

   ```sh
   npx supabase secrets set --env-file .env.push.local --project-ref YOUR_PROJECT_REF
   npx supabase functions deploy web-push --project-ref YOUR_PROJECT_REF --use-api
   ```

   `supabase/config.toml` disables gateway JWT verification for this function because
   its handler validates `WEB_PUSH_JOB_TOKEN` itself. The VAPID private key and job
   token belong only on the server. Do not use `VITE_` prefixes for either.

4. Through the Supabase SQL editor or a privileged setup process, put the project
   URL and the **same** job token in Vault under these exact names:

   ```sql
   select vault.create_secret('https://YOUR_PROJECT_REF.supabase.co',
     'aura_web_push_project_url');
   select vault.create_secret('YOUR_WEB_PUSH_JOB_TOKEN',
     'aura_web_push_job_token');
   ```

   Update existing named secrets instead of creating duplicates. The Cron function
   stays idle until both exist. Never paste real tokens into source files or logs.

5. Set `VITE_WEB_PUSH_PUBLIC_KEY` to the generated public key on each website's
   production build environment, then build and deploy the website. It must match
   `WEB_PUSH_PUBLIC_KEY` on the function. Yandex's Dockerfile and deploy script pass
   it as an optional public build argument. An empty key keeps device push disabled
   with an explanatory message; the in-app inbox continues to work.

6. Verify `/manifest.webmanifest`, `/sw.js`, `/offline.html`, and `/pwa/*` are served
   directly with the correct content types. Registration uses
   `updateViaCache: "none"`. Cloudflare `_headers` and Nitro route rules set
   `no-cache` on release files; `/sw.js` must not receive an overriding long CDN
   cache TTL. The offline page is static HTML and must never be rewritten to an
   authenticated app response.

7. Install and opt into notifications using active test school accounts on a real
   iPhone (iOS 16.4+) and Android device. Trigger a permitted inbox notice, verify
   closed-app receipt and its destination, then verify logout, device opt-out, and
   account switching. Run database security advisors after deploying the migration.

Until steps 2–5 are completed, this implementation does not deliver production push.
Physical-device delivery depends on browser permissions, installation on iOS,
push-provider access, and operating-system delivery policies.

## Validation

```sh
npm test
npm run test:pwa:push
npm run test:pwa:worker
npx tsc --noEmit
npm run test:db -- supabase/tests/web_push_test.sql
npm run build:yandex
npm run test:pwa:browser
npm run test:pwa:experience
npm run build:cloudflare
```

The browser test requires Playwright and Google Chrome, following existing repository
conventions. Set `AURA_PLAYWRIGHT_PATH` or `AURA_CHROME_PATH` when necessary. It starts
and stops its own local production server, tests Android installation, iOS guidance,
Russian offline recovery, private-cache exclusion, push payload/navigation behavior,
browser updates on reload without prompts, and automatic queued updates on installed-app reopening.
OS installation dialogs and incoming push transport are
controlled stand-ins; iOS behavior is emulated in Chromium, not device-certified.

The experience test runs against Vite (`AURA_TEST_URL`, default port 8080) with
intercepted synthetic account traffic. It verifies native prompt failures and
retries, Web Install cancellation and success with user activation, restored-page
installed status, automatic browser-specific guidance without a dropdown, clipboard
denial, and mobile overflow. OS APIs and user agents are simulated in Chromium;
real-device menu wording and OS installation remain device checks.

The SQL tests verify ownership, endpoint validation, queue isolation, lease recovery,
retry backoff, cancellation, expired-device pruning, and function grants. The browser
screenshots are written to `/tmp/aura-pwa-android.png` and `/tmp/aura-pwa-ios.png`.
Repository-wide lint currently has pre-existing errors; lint changed files separately
and track the baseline without rewriting unrelated components.

## Operations and rollback

Monitor the `aura-web-push-minute` job in Cron, `web-push` logs, and passive push
health metrics (`push_pending`, `push_failed_24h`). Read and resolved inbox
notifications are pruned after 365 days. Privileged queries:

```sql
select status,count(*) from private.web_push_jobs group by status;
select last_error,count(*) from private.web_push_jobs
where status='failed' group by last_error;
select jobname,active from cron.job where jobname='aura-web-push-minute';
```

Disable delivery by removing its Cron job or its Vault job token. Existing in-app
notifications remain intact. Disable new opt-ins by removing the public build key
and redeploying. Keep existing tables during a rollback so a compatible release
can resume; invalid subscriptions are pruned during subsequent delivery.

A rollback to an earlier PWA release uses the same queued installed-app update and
normal browser-reload behavior.
A rollback to a release without a worker requires a deliberate cleanup worker at
`/sw.js` (unregister and remove only `aura-public-*` caches); removing the script alone
will leave an installed worker controlling clients. Do not clear all origin storage,
which would also clear user authentication and preferences.

## Platform sources

- [WebKit: iOS Home Screen Web Push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- [WebKit: Safari 26 Home Screen installation](https://webkit.org/blog/16993/news-from-wwdc25-web-technology-coming-this-fall-in-safari-26-beta/)
- [Microsoft: Web Install API](https://github.com/MicrosoftEdge/MSEdgeExplainers/blob/main/WebInstall/explainer.md)
- [Mozilla: Firefox web apps on Windows](https://support.mozilla.org/en-US/kb/web-apps-firefox-windows)
- [Google: iOS Chrome Home Screen shortcuts](https://support.google.com/chrome/answer/15085120?co=GENIE.Platform%3DiOS&hl=en)
- [Samsung: Home Screen web apps](https://samsunginternet.github.io/docs/homescreen)
- [Google: PWA installation](https://web.dev/learn/pwa/installation)
- [Supabase: scheduling Edge Functions with Vault](https://supabase.com/docs/guides/functions/schedule-functions)
- [Web Push library](https://github.com/web-push-libs/web-push)
- [Apple: layout](https://developer.apple.com/design/human-interface-guidelines/layout)
- [Apple: accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)

## Cloudflare push discovery and device test

Cloudflare's browser bundle embeds Vite variables at build time. A Worker runtime
variable does not populate `import.meta.env`. The local environment had the public
VAPID key, but the live Cloudflare bundle inspected on October 5 did not.

`get_web_push_public_key()` now exposes only the public key from the configured
backend. A build without `VITE_WEB_PUSH_PUBLIC_KEY` discovers it before showing
notification consent; **Yes** still calls the permission API directly from the
user gesture. Failed discovery preserves an existing owned subscription and can
retry when connectivity returns. The separate private configuration RPC remains
inaccessible to browser roles.

Apply `20261005024433_web_push_discovery_and_test.sql` and deploy `web-push-test`
with `web-push-test/deno.json`, its lockfile, and the shared `web-push/policy.ts`.
The function verifies the caller with Supabase Auth, atomically claims only their
owned device, and limits tests to one per minute per device. It returns HTTP 202
and uses `EdgeRuntime.waitUntil` to send real Web Push after 20 seconds. Delivery
rechecks subscription ownership and account activity, so opt-out or logout during
the delay cancels the test. Closing the browser does not cancel the server timer.

Use **Settings → App settings → Test push in 20 seconds** (available to teachers and
administrators) after enabling device notifications, then minimize Aura. The test is not
an inbox notice and does not create school records. A successful schedule or push-service
acceptance still does not prove that the operating system displayed the notification.

The October 5 fix was deployed directly to the Cloudflare Worker as version
`14d2e0c5-6a74-4bff-b919-78530cc0b4d1`, with an intentionally empty public-key
build variable. Fresh live-browser requests confirmed HTTP 200 public-key discovery
from Supabase. The hosted test function rejects anonymous requests with HTTP 401;
39 database assertions and five isolated delayed-sender tests verify the permission,
ownership, throttling and cancellation boundaries. Physical OS display remains an
on-device check using the button above.

## CIS browser compatibility (October 13, 2026)

See [the verified market and compatibility review](./pwa-cis-android-compatibility-2026-10-13.md) and [saved September market data](./pwa-cis-market-snapshot-2026-09.json). Yandex Browser/app and Mi Browser have dedicated Android guides; desktop Yandex uses its side-panel guide. Huawei Browser recommends a bookmark in the signed-in browser and does not receive Aura’s automatic/native install invitation, because Quick App session transfer has not been established. Shared-storage login and expired-token rotation are tested with the real Auth SDK; physical OEM installation remains a device check.

## Verify the website handoff release

Run `npm run verify:pwa:deployment -- https://aura-academy.uk` after a website
release. It checks both the same-origin cookie route and the browser entry bundle,
plus Auth rejection and cross-origin protection, without account credentials.
A backend-only release cannot preserve Safari login after Add to Dock. See the
[October 14 macOS failure diagnosis](./pwa-macos-login-transfer-failure-2026-10-14.md)
for the confirmed outdated-live-release failure and fresh-install retest steps.
