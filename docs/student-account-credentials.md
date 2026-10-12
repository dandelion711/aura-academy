# Student account credentials

Teachers can give new students both an email/password login and a one-time sign-in link. This applies to cohort setup and enrollment into an existing managed cohort.

- Opening **Create new student** generates a 20-character password with three readable groups. It uses Web Crypto random bytes with rejection sampling, includes uppercase/lowercase letters and digits, and avoids ambiguous characters. It is a standalone generator, not an integration with Apple Passwords.
- The password can be edited, revealed or regenerated. Account creation stays disabled until the name, email and password are valid (at least eight password characters).
- The `manage-user` function accepts and validates the supplied password for teachers as well as administrators. It no longer substitutes an unknown password for teacher-created students.
- After saving, a one-time link is prepared and **Copy login details** enables when it is ready. The button copies directly without opening a popup or revealing a message field. The payload contains exactly three lines: `Login: <email>`, `Password: <password>`, and the bare one-time URL, with no expiry or instruction text.
- Shared links always use `https://aura-academy.uk/sign-in#token=...`, including from localhost, LAN or preview instances. Previously cached links are normalized to this domain before copying. New links are also generated with this fixed domain.
- If the Clipboard API is unavailable or rejects a write, an invisible, immediately removed selection provides a direct-copy fallback. If both methods fail, a concise error asks for clipboard access; no credential text is revealed.
- Clicking **Create & activate** or **Create draft** as a teacher opens a sharing confirmation when students are enrolled. Each student is listed, with email/password/link copy controls for accounts created during setup. Saving requires checking **I have shared the login details with all students who need them.** Cancelling returns to review without saving.
- Links generated during setup are cached in component state and reused in the confirmation and save retries. Opening confirmation does not replace links already copied to students. Existing students’ passwords cannot be retrieved; their rows offer explicit one-time-link creation using the existing permission checks.
- A failed link request can be retried without recreating the saved student. Existing account management permissions and link expiration/redemption rules are preserved.
- Passwords are held only in component state for the account creation session. They are excluded from directory records, saved cohort drafts, local/session storage and server responses. Copy them before leaving the flow.

## Release

Deploy the frontend and updated `manage-user` Edge Function together. The old function discards teacher-supplied passwords; the new function rejects creation requests without a valid password. No database migration is required. These source changes have not been deployed.

## Verification

- 400 unit tests, including password generation/readiness, exact three-line formatting and production-domain normalization, passed.
- Four tests using the actual `manage-user` handler with isolated Auth/database adapters passed, including teacher-supplied passwords, invalid passwords and account-management restrictions.
- 38 login-link/auth tests and 34 isolated SQL assertions passed.
- TypeScript, scoped ESLint, Deno type checking and production build passed.
- The teacher browser suite passed against the refreshed preview, including generation, editing, show/hide, exact three-line copying from localhost, actual clipboard fallback, denial without text disclosure, direct copying without dialogs, mobile layout, link failure/retry and absence of stored passwords. Sharing confirmation checks cover disabled saving before acknowledgement, cancellation without saving, per-student copying and preservation of the shared link across confirmation reopening and save retry. No live student accounts were created during verification.
