# Student sign-in links

Implemented 12 October 2026. Administrators open **People → Students**, choose the link icon beside an active student, then create and copy a sign-in link. Links last exactly **168 hours (7 days)** and allow one sign-in. Creating a replacement invalidates the previous unused link; the dialog can also revoke its displayed link. Existing sessions keep working.

The student opens `/sign-in#token=…`, chooses a browser, then confirms **Sign in as [profile name]** (or **Sign in** when no name is available). Merely opening, previewing, checking, displaying the name, or copying the link does not consume it. Expired, used, revoked/replaced, invalid and unavailable-account states have distinct messages. Every terminal state offers an administrator/new-link explanation and the normal email/password sign-in. A browser already signed in shows an explicit account-switch explanation with the target student's name on the sign-in action.

**Open Safari/Open browser** targets `/sign-in/browser#token=…&handoff=1`. The original page records the attempt in its fragment before invoking native navigation and replaces the browser button with **Copy sign-in link** and a short paste instruction. This source fallback works even when the native scheme is silently rejected and the destination never loads. Refreshing keeps the fallback. The destination rechecks browser detection and link validity: a detected in-app browser receives the same manual help, while a detected ordinary browser with no existing account automatically redeems once and saves its session. An existing account requires explicit sign-in confirmation before switching. Errors and used links never trigger automatic redemption retries. The destination route remains a private sign-in credential; its ordinary-browser automatic sign-in is the continuation of the requested browser transfer, unlike the non-consuming original welcome page.

The regular sign-in screen says **Hi, [profile name]** above **Welcome to Aura**. Inspection returns only the target student's trimmed display name (up to 120 characters) for a valid unused link, alongside its expiry. It returns no email or account ID. Invalid, used, revoked, expired and unavailable links return no name. Anyone holding a valid link can see this greeting, so the link remains a private credential. Profiles without a name receive the generic welcome. Names are rendered as text and removed when a different link is checked.

## Session and token security

- The Edge Function generates 32 cryptographically random bytes; only their SHA-256 hash is stored in `private.student_login_links`. Tokens carry no email or password.
- A fragment keeps the token out of the initial HTTP request. It travels only in a JSON POST to the dedicated function. No token or session is logged by application code. Responses have `Cache-Control: no-store` and `Referrer-Policy: no-referrer`; the page clears the fragment upon redemption or a terminal state.
- Issuance/revocation validate the caller through Auth `getUser`, then require an active administrator in the database. Issuance targets active students only and is limited to 100 links per administrator per hour.
- The table has RLS and no client grants or policies. Its four invoker RPCs are executable only by `service_role`. The service-only/no-policy arrangement is intentional; the security advisor's informational [RLS Enabled No Policy notice](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) does not call for granting browser access.
- A row lock plus timestamp update makes consumption atomic. Only the winning request gets the student ID. After consumption, the function generates a fresh Supabase magic-link token, verifies it server-side with a separate client, and returns a session for that same Auth user ID. Supabase's global email OTP expiry settings are unchanged.
- Session creation fails closed: a server crash, lost response or verification failure after consumption cannot make the same link mint another session. The page rechecks its state and offers a new administrator link or password sign-in. No recovery mechanism turns a consumed link into a reusable credential.
- The existing AuthProvider saves the session, loads the user's real profile, rejects inactive accounts and handles refresh/retry. Link lifetime and saved-session lifetime are separate.

Treat an unused link as a private credential: possession is enough to sign in. Administrators copy links for private distribution; the feature does not send messages or email automatically. Replacing/revoking a link does not revoke sessions already created from it.

## Browser behavior and design

The screen uses the portal's Aura logo, mascot, Fraunces/Inter typography, navy actions, rounded surfaces, shared buttons and language switcher. GSAP entrances and state transitions are scoped and cleaned up through `useGSAP`; `prefers-reduced-motion` disables them. Actions have at least 44px touch areas, visible focus treatment, live status/error feedback, and English/Russian copy. These apply Apple's accessibility, layout, motion, feedback and account-management principles to the existing web design.

The sign-in page detects embedded browsers using locally bundled, pinned `inapp-spy@5.0.10`, with the existing WebView heuristics as a fallback. Ordinary Safari/Chrome and installed apps retain the normal sign-in page. An embedded browser gets a compact guide, one browser action where supported, and a quieter **Continue here** action underneath. Copying is disclosed only through the fallback, with selectable text if the clipboard is blocked.

Android **Open browser** attempts a package-independent browser intent with the unused token fragment and a fallback URL. iOS 17+ over HTTPS offers a best-effort **Open Safari** link through the undocumented `x-safari-https` scheme. Older/unknown iOS versions receive manual Safari toolbar or app-menu guidance. Named social apps get menu guidance; generic iOS WebViews get the Safari compass illustration. No automatic redirect or token consumption happens during guidance.

Both native target and Android fallback point to `/sign-in/browser`. The fragment-only `handoff=1` is a UI hint, never proof of browser identity or permission to skip validation. A marker cannot make a detected app look like a system browser. The `/browser` route gives detected apps manual help even without the marker. There is no native-navigation retry on either page. Browser detection is heuristic: a Safari View Controller sharing Safari's user agent may still be treated as an ordinary browser and complete sign-in within that app. A second detection route cannot establish that an actual system-browser handoff occurred. Physical app/device testing is required to assess this limitation; no universal external-browser guarantee is claimed.

Safari View Controller can share Safari's user agent. The detector's experimental Safari-controller probe is not enabled because it documents false positives; **Browser help** exposes the same guide manually if detection misses a mobile app. Native menu placement, scheme blocking and browser persistence require real-device verification.

Research found no dedicated browser-escape skill. [inapp-spy](https://github.com/shalanah/inapp-spy) had 103 stars and a June 2026 update when reviewed; [detect-inapp](https://github.com/f2etw/detect-inapp) had 256 stars but its last push was in 2023. Smaller escape libraries were reviewed as references rather than dependencies. [InAppDebugger](https://github.com/shalanah/inapp-debugger) documents escape schemes; Apple's [Safari View Controller documentation](https://developer.apple.com/documentation/safariservices/sfsafariviewcontroller/) confirms its Safari toolbar button. No login token is routed through an external redirect service.

Login is saved in the browser's storage profile, not across the entire device. External opening is controlled by the host app and cannot be guaranteed. The embedded browser may use ephemeral storage. Actual messaging-app and Safari/Android device testing is still needed; viewport tests do not establish those apps' behavior.

## Backend deployment

Applied to the configured **Aura University** Supabase project (`vwazzlonsewdakxmqirg`):

- Migration `20261011182553_student_login_links.sql` (local version matches hosted history).
- Greeting migration `20261012035116_student_login_link_greeting.sql` adds the limited valid-link display name.
- Edge Function `student-login-link`, version 2. Gateway JWT verification is disabled because inspection/redemption authenticate through the token; administrative actions perform their own verified-user and database-role checks.
- No new secrets or email-provider configuration are needed. The function uses the existing Supabase URL, public key and server-only privileged key.

The frontend source and generated route tree are ready for the next website deployment. The website release has not been published by this change.

## Verification

- `npm test`: 373 existing tests passed.
- `npm run test:login-links`: 38 auth/handler and browser-detection tests, plus 30 isolated PostgreSQL assertions. Includes bound-student greetings, suppression on terminal links, and token/marker preservation through native destinations and Android fallback URLs. Detection cases include iOS 15/16/17/18/26, iPad desktop agents, Telegram's client bridge, social apps, Android WebViews and standalone browser exceptions.
- `npm run test:login-links:browser`: actual administrator/student pages, the actual Edge handler and the actual PostgreSQL token gate, with synthetic Supabase Auth and unrelated portal responses. Checks creation/copy/replacement/revocation, non-consuming browser guidance/copying, **Continue here**, redemption/replay/expiry, password fallback, session restoration, reduced motion and Russian mobile layout. An HTTPS proxy checks iOS 16/17/26, Android and ordinary-browser page variants. Native navigation is intercepted to simulate silent rejection or throwing; Clipboard success/denial is simulated in proxy cases. Checks source fallback without destination navigation, persistence through reloads, direct `/browser` app detection with/without a marker, selectable-link recovery, one automatic destination redemption under Safari/Android Chrome agents, saved sessions, existing-account confirmation and fail-closed exchange without retries. It does not launch real device browsers.
- TypeScript, Deno type checking, scoped ESLint and production build passed. ESLint retains the existing AuthProvider fast-refresh warning.
- Hosted PostgreSQL rollback fixtures passed for 168-hour lifespan, non-consuming preview, bound student redemption, replay rejection, replacement and expiry. Additional greeting fixtures verify the bound name, omission of email/account ID, terminal-link privacy and service-only RPC grants. Test accounts and links were rolled back.
- Live endpoint checks passed: GET rejected without consumption, unknown-token inspection returns `invalid`, unauthenticated issuance is rejected. Hosted RLS and RPC privileges were verified.

Browser checks require Vite on port 8080 and Playwright. Set `AURA_PLAYWRIGHT_PATH` if using a shared package; `AURA_TEST_URL`, `AURA_CHROME_PATH` and `AURA_TEST_OUTPUT` are optional. Screenshots are written to `/tmp/aura-student-login-links` by default. Synthetic Auth tests do not validate a real hosted session exchange or real device browser handoff.
