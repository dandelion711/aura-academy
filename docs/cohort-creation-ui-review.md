# Cohort creation design review

Reviewed on 12 October 2026 using the apple-design skill, the supplied iPhone screenshots, the React implementation, and local browser checks. This is a responsive web application for teachers and administrators; Apple's accessibility, layout, and clarity principles apply, rather than native navigation conventions.

## Summary

Rating after the targeted fixes: **Good**. The form's job is to build a teaching plan, enroll students, and configure initial payments in one guided flow. Its restrained navy controls and serif headings fit Aura's academic identity.

## Resolved findings

- **High — Student sign-in action was difficult to discover.** The borderless chain icon required guessing its meaning. `buttons.md › Content`: “Consider using text when a short label communicates more clearly than an icon.” Cohort creation now shows an outlined, labeled button beside the new student's account status, with a student-specific accessible name. The concurrent generated-password feature uses **Share login details** for this action; link-only contexts use **Create sign-in link**.
- **Critical — Native date fields exceeded their form boundaries.** Explicit border-box sizing, zero minimum width, constrained maximum width, and scoped Safari date-control styles keep beginning, ending, and joining dates inside their columns. `layout.md › Best practices` calls for adaptation to available space; `text-fields.md › Best practices` recommends consistent widths and spacing.

The labeled sign-in button has a minimum 44 CSS-pixel height, wrapping text, and visible keyboard focus. `buttons.md › Best practices` specifies a hit region of “at least 44x44 pt”; CSS pixels are the web implementation's logical units, rather than a physical-device measurement. Navy `#173c5a` on its white resting background has **11.47:1** contrast, above the 4.5:1 text minimum in `accessibility.md › Vision`.

## Verification and limits

- Complete teacher and administrator creation flows pass in Chrome with intercepted backend requests. No live accounts or cohorts are created by these checks.
- Date boundaries are checked at 320px and 390px widths in Chrome and mobile WebKit. WebKit receives the rendered form's markup and styles; its full sign-in harness stalled, so this verifies native layout rather than authenticated WebKit interaction. No physical iPhone was used.
- Subject suggestions exclude the active field. Currency search accepts names and codes, including Russian/Ruble/RUB, and offers every currency supported by the runtime catalog used in validation. Localized currency names are searchable too.
- Teacher creation saves the requested three-lesson target and a per-lesson pay rate with the selected currency.

Keep the existing step progress, grouped fields, hints, and single prominent Continue action. These changes preserve the visual hierarchy while making the sign-in action discoverable.
