# Design review: student and certificate portals

Reviewed 2 October 2026 using the apple-design skill and GSAP React/core skills. The initial request was read-only; implementation followed the user's explicit approval.

## Summary

**Pre-change rating: Critical issues.** The portals have a coherent academic identity: serif headings, a restrained navy palette, and a prominent next-lesson card. The main failures were accessibility and task priority, rather than visual identity. The changes preserve that identity while making records easier to read and reach.

This is a React/TanStack web application. Apple’s accessibility, layout, typography, writing, and motion principles apply; native Apple menu bars, tab bars, and window conventions are not requirements for this website.

## Critical

### Contrast in student records and certificate grades

- **What:** Rendered muted text uses Tailwind slate-400, approximately `#90a1b9`, at 10–12px. Its contrast against white is **2.63:1**. Calendar dates use white on emerald-500 (**2.51:1**), amber-400 (**1.73:1**), and sky-500 (**2.77:1**). Small, regular text needs 4.5:1.
- **Why:** `accessibility.md › Vision`: “Strive to meet color contrast minimum standards.” [Apple accessibility guidance](https://developer.apple.com/design/human-interface-guidelines/accessibility).
- **Fix implemented:** Muted portal text now uses `#45556c` (**7.56:1** against white). Student record cards have opaque white surfaces. Calendar states pair pale backgrounds with dark text; present, late, excused, and absent combinations measure approximately **8.17–8.55:1**. Status symbols supplement color in dates and legends.

## Improvements

### High: touch targets and accessible navigation

- **What:** Calendar controls were 36×36px, the language control was 30px high, and certificate header links were 20px high. The account menu was named only by initials.
- **Why:** `accessibility.md › Mobility`: “Offer sufficiently sized controls.” `buttons.md › Best practices`: “Make buttons easy for people to use.”
- **Fix implemented:** Header controls, buttons, and form controls in the reviewed surfaces have a minimum 44px height. Calendar arrows are 44×44px. Date hit areas use 44px height and responsive column widths, reaching 44px width where space permits. Visible date tiles are 40px high, with an inset selection border and 12px between weeks, so selection cannot overlap neighboring dates. The grid uses more of the card width, and status marks sit below date numbers; overlapping lesson-count badges were removed to keep cells readable. Keyboard focus stays inside the calendar hit areas. Skip links lead to focusable main content, and the account menu has a descriptive name.

### High: certificate task priority and class continuity

- **What:** Public serial verification preceded the signed-in student’s academic records. Following a certificate link from a selected class lost that context on return.
- **Why:** `layout.md › Visual hierarchy`: “Order content by relative importance.”
- **Fix implemented:** Signed-in records precede public verification. Certificate URLs carry the selected class and workspace view; return navigation restores the class’s performance screen. A “Show all courses” action removes the filter. Public visitors retain verification as the primary task.

### Medium: small-screen type and score reflow

- **What:** Certificate summary labels were 10px on phones. At 320px, the denominator in “92 / 100” wrapped onto another line. Longer Russian summary labels exceeded their available width.
- **Why:** `typography.md › Ensuring legibility`: “Use font sizes that most people can read easily.” `layout.md › Adaptability`: “Be prepared for text-size changes.”
- **Fix implemented:** Summary labels are 12px, can wrap within their cards, and keep counts aligned. The full score stays together, while its supporting explanation wraps independently. Student metadata previously at 10px has an 11px floor.

### Medium: recovery and content clarity

- **What:** Empty certificates offered no next step; student loading failures had no retry control. Student search prompts referred to other students, missing assessment links used technical wording, and announcements were initially hidden behind another disclosure.
- **Why:** `writing.md › Best practices`: “Provide clear next steps on any blank screens.” “Write clear error messages.”
- **Fix implemented:** Empty states offer course progress, clear search, or all courses as appropriate. Student data and public verification errors can be retried. Loading has an accessible status. Student searches use student-specific wording, final grades say “Final course score,” unavailable evidence says “Record not shared,” and completed assessments explain certificate issuance. Announcements initially show their content. New copy is available in English and Russian.

### Medium: repeated animation delays

- **What:** GSAP entrances started at zero opacity, moved content 18px, and took up to 0.91 seconds with stagger. Below-the-fold cards were also faded until scroll-triggered entrances.
- **Why:** `motion.md › Providing feedback`: “Aim for brevity and precision in feedback animations.” [Apple motion guidance](https://developer.apple.com/design/human-interface-guidelines/motion).
- **Fix implemented:** Text stays fully visible. Visible records move 6px over 0.24 seconds, with at most 0.06 seconds of stagger. Navigation highlights take 0.22 seconds, and progress feedback takes 0.35 seconds. Below-the-fold content is immediately visible. Existing scoped `useGSAP`, cleanup, and reduced-motion behavior are retained. [GSAP React guidance](https://gsap.com/resources/React/).

## Craft notes

**Judgment:** The academic serif and navy lesson card belong to this product and should remain its signature. Translucent record cards added decoration without helping students interpret their records; opaque surfaces give the typography and data more authority. The next-lesson card now uses less height on compact screens so homework and progress are easier to reach.

## What works

- Grade components expose both the score and its weighting.
- Missing grades remain distinct from zero.
- Calendars already provide full date and lesson descriptions to assistive technology.
- Charts include text labels and counts alongside visual marks.
- The certificate document separates the academy record, issuer, verification link, and download action.
- Motion already uses component scopes, cleanup, and system reduced-motion preferences.

## Verification and limits

- Rendered preview review: desktop, 390px, and 320px; English and Russian; student navigation, attendance, homework, performance, billing, announcements, notifications, certificate progress and empty states.
- Verified class-specific certificate navigation and return URL in the browser.
- Confirmed no horizontal page overflow at 320px and a single-line final score; measured updated header controls and calendar colors in the rendered DOM.
- All **223 automated tests** pass. Production build, TypeScript check, and lint for edited TypeScript files pass. Repository-wide lint remains blocked by existing errors in the installed apple-design skill and unrelated course-platform code.
- Preview data contains no issued certificate. Issued-document rendering, PDF download, live failure states, operating-system appearance preferences, and 200% text enlargement were reviewed in source where possible, but are not claimed as runtime-verified. This is not a complete WCAG conformance certification.
- System dark appearance remains a separate follow-up. Increased-contrast and reduced-transparency CSS fallbacks were added to the reviewed portal surfaces; reduced-motion support is retained.
