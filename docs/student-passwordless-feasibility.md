# Student sign-in links: feasibility assessment

This initial assessment is superseded by the [implemented seven-day sign-in-link flow](student-login-links.md). The 15-minute proposal below was not adopted.

Reviewed 12 October 2026. Conclusion: feasible with Supabase passwordless authentication. A link can establish a normal saved session without entering an email or password. Persistence belongs to a browser storage profile, not to the whole physical device.

## Evidence from this project

`src/lib/supabase.ts` already enables session persistence, automatic refresh, and URL session detection. `AuthProvider.tsx` subscribes to auth events and loads the authenticated user's database profile, rejecting inactive accounts. The same pipeline accepts a session created by `verifyOtp`; a separate student identity system is unnecessary.

The existing account-management function creates accounts with `email_confirm: true`. That administrative flag does not prove the student owns the recorded address. Confirm the intended delivery destination before distributing access links. Account settings currently require a password to change credentials; passwordless account recovery and changes need a corresponding design.

## Proposed student experience

1. Deliver a fresh link privately to the student's established email or messaging account. Staff can issue it after authorization; a self-service request can use email with `shouldCreateUser: false` to avoid enrolling unknown users. Return generic request responses and rate-limit issuance.
2. Open an HTTPS link on the school domain. Show a minimal page with **Continue to my account** and instructions to open in Safari/Chrome if the student wants to keep access there. Do not redeem on GET, HEAD, page mount, or background prefetch.
3. On an explicit tap, redeem the Supabase token hash with `verifyOtp({ token_hash, type: "email" })`. It is a bearer credential even though its name includes “hash.” Fix the token type and destination in application code rather than trusting URL values.
4. Let the normal auth subscription load the profile and enter the portal. Clear the token from the URL and keep the regular refreshable session. Subsequent visits in that browser use the saved session rather than reusing the link.
5. Expired/used links offer a fresh link or a manually entered email OTP. If already signed in to another account, require explicit account-switch confirmation.

[Supabase supports magic links and email OTP verification](https://supabase.com/docs/guides/auth/auth-email-passwordless). Staff-issued links can use [server-side `admin.generateLink`](https://supabase.com/docs/reference/javascript/auth-admin-generatelink); never expose the privileged key or a public endpoint that hands anyone a student's token.

## Security properties and limits

- Use a single-use, unpredictable token with a short lifetime; **15 minutes is a proposed product setting**, not the current verified project setting. Enforce expiry and consumption on the auth server, including concurrent redemption. A short URL must still contain sufficient random entropy, not a six-digit globally redeemable identifier.
- Whoever obtains an unused link can sign in first. Single use prevents replay after redemption; it does not prevent theft or forwarding before redemption. Delivery ownership is the authentication factor. Avoid shared group chats and public student lists.
- Prefer a school-owned URL. If adding a short-link alias, generate at least 128 random bits, retain only its hash in a private server store, limit its lifetime, and protect lookup and issuance. GET must not consume the underlying auth token. This adds infrastructure; using the native Supabase token directly is simpler initially.
- Keep login tokens out of analytics, proxy/application logs, referrers, and caches. Use `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, strict redirect allowlists, URL cleanup, and no third-party content on the redemption page. URL cleanup cannot undo logging on the initial request. The current browser session uses localStorage, so preventing script injection remains essential.
- Preserve database authorization and inactive-account checks. A frontend role picker is not access control. Sensitive account changes should require fresh authentication. Session duration and revocation are separate from link expiry; configure them deliberately.

These token controls follow [OWASP's guidance for credential-bearing links](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html). The explicit tap reduces accidental consumption: [Supabase documents email security scanners consuming links and recommends a confirmation page](https://supabase.com/docs/guides/auth/auth-email-templates). It is not proof of identity and cannot stop a scanner that performs the confirmation action.

Avoid a callback relying on a PKCE verifier generated in a different browser: [Supabase's standard PKCE exchange requires the initiating browser/device](https://supabase.com/docs/guides/auth/sessions/pkce-flow). Direct token-hash redemption supports the proposed independently delivered link, with the bearer-token tradeoff described above.

## In-app browsers

| Environment                           | Expected behavior; real-device validation still required                                                                    |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Safari/Chrome with persistent storage | Saved session can survive reload/reopening, subject to browser clearing and server session policy.                          |
| Android standard Custom Tab           | Shares the supplying browser's state.                                                                                       |
| App-owned embedded WebView            | Can sign in if JavaScript, networking, and storage work; storage can be isolated from Safari/Chrome and other apps.         |
| Private/ephemeral browser             | Can sign in during that browsing session; login may disappear on closure.                                                   |
| Switch browser after redemption       | Do not assume session transfer. The used link cannot establish a new session; request a fresh link in the intended browser. |

[Android distinguishes Custom Tabs from isolated WebViews](https://developer.android.com/develop/ui/views/layout/webapps/overview-of-android-custom-tabs). [Apple allows persistent and nonpersistent WebView stores](https://developer.apple.com/documentation/webkit/wkwebsitedatastore?changes=la_5). Those capabilities do not establish the settings used by any particular messaging app. Do not promise device-wide persistence or force external opening through undocumented app-specific tricks.

## Tests and release validation

`scripts/test-passwordless-feasibility.mjs` runs against Vite using the actual frontend Supabase client and auth provider, with **all backend responses intercepted**. It passed:

- OTP verification signs into the existing student portal with zero password requests.
- Login survives reload and reopening with restored browser storage.
- A separate browser storage profile starts signed out.
- Simulated expired/already-used responses produce no session and leave the browser on login.

The 18 existing auth-session unit tests also passed. The existing `test:auth:browser` password-login suite timed out twice waiting for the certificates redirect; that separate failure remains unresolved. This experiment does **not** test a deployed callback, real backend expiry/replay protection, short-link generation, delivery, or real app WebViews. Production login has not been changed.

Run the experiment after starting Vite on port 8080:

```sh
node scripts/test-passwordless-feasibility.mjs
```

Set `AURA_PLAYWRIGHT_PATH` to a Playwright package if it is not installed locally. `AURA_TEST_URL` and `AURA_CHROME_PATH` can override the server/browser paths.

Before release, use disposable staging accounts to test actual valid/expired/used links, simultaneous redemption (exactly one successful session), unauthorized issuance, inactive students and row-level data access, scanner GETs, logging/redirection leakage, refresh and revocation. Test the apps students actually use on iOS and Android, including app restart, external-browser switch, cleared storage, and home-screen installation.
