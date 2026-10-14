# Portal localization

The student and teacher learning views, their shared sign-in screen, the certificate portal, and public verification pages support English and Russian. The administrative learning view and system guide remain English. Course names, announcements, teacher feedback, people’s names, and issued certificate documents preserve their original text. Certificate controls and request forms follow the interface language; the certificate itself and its PDF remain English.

The existing `gou-locale` browser preference is shared across the portals and marketing pages. A language selector is available on sign-in, learning portal headers, certificates, and verification. Unsupported stored locale values fall back to English. The document language, portal page title, visible dates, currency amounts, and plural counts follow the effective interface locale. Dates retain their existing timezone and machine-readable form values.

## Add a language

1. Add its code, native display name, and Intl locale to `src/i18n/locales.ts`. The language menus are generated from this registry.
2. Copy `src/i18n/portal/en.ts` to a new catalog in `src/i18n/portal/`, translate the values, and retain the source keys and interpolation placeholders. Declare the catalog with `satisfies PortalCatalog` so TypeScript checks completeness.
3. Register the catalog in `portalCatalogs` in `src/i18n/portal-messages.ts`.
4. Add its noun forms to `countCatalogs` in `src/i18n/portal-counts.ts`. Use the language’s Intl plural categories (`one`, `few`, `many`, etc.) and always include `other`.
5. Run `npm test`, `npx tsc --noEmit`, and both portal browser scripts with Vite running. Browser tests intercept backend requests and cover English workflows, Russian switching and persistence, mobile layouts, and the administrative language scope. Extend their checks for the new language.

Marketing translations are independent. Languages without a marketing catalog use English there until that catalog is added.

## Add interface copy

Use `usePortalI18n()` in a React component, then `tr("English source message")`. Add that exact message to the English catalog and every translation catalog. Supply whole sentences with named placeholders when values need to move between languages: `tr("Good afternoon, {name}.", { name })`. Values are plain React text; no translated HTML is inserted. Use `count("lessons", total)` for counts instead of concatenating singular words and suffixes.

Translate known system labels at their display point, keeping stored enum values and identifiers unchanged. Keep authored course content and certificate details outside translation calls. Unknown server error messages fall back to their original text; common account and notification errors have Russian entries. `PortalLanguageScope` controls the effective language for shared components without changing the saved preference.

English source messages are stable lookup keys; their catalog values may be revised without renaming every caller. Use whole messages with named placeholders for new instructions, especially dates, financial consequences, and accessible labels. Use `recurrenceLabel(interval)` for recurring lessons so Russian number agreement is correct across the full phrase. `number(value)` formats a number for the effective locale.

Use `PortalErrorMessage` for error displays, with a fallback describing the operation that failed. It translates known validation messages and places unknown technical errors under “Technical details.” Keep pending, completed, and uncertain payment states separate. Account password verification uses the Auth error code to distinguish invalid credentials from service failures and rate limits.

`node --experimental-strip-types scripts/test-portal-writing-browser.mjs` exercises delayed and failed report checks, notification filters and accessible counts, password-verification failures, and pending versus completed email changes in English and Russian. As with the other browser scripts, start Vite and provide `AURA_TEST_URL` and `AURA_PLAYWRIGHT_PATH` when needed. Its backend requests are intercepted. The learning portal script's `--finance-review` scenario checks the administrator's cancellation amounts before applying; the normal teacher flow checks that restricted financial details remain unavailable.
