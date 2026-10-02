# Portal design and motion refinement

The student overview should make the next lesson and current course progress visible together. Aura's blue lesson card and calendar date are the focal point; navigation and supporting records stay quiet. Apple's layout, hierarchy, and motion principles apply here as web design guidance, rather than native macOS conventions.

## Design decisions

Retain the existing light palette: canvas `#f3f6fa`, white cards, content `#173c5a`, secondary text `#45556c`, and borders `#dde5ed`. The lesson surface uses `#173c5a` with a restrained `#2c5b7b` highlight. Secondary text on white is 7.58:1; navy on white is 11.47:1; white on the lightest part of the lesson surface is 7.27:1. Fraunces remains reserved for headings and the lesson subject; Inter carries controls and records. Existing heading sizes are 28–36px, body/control text 14px, and secondary labels 11–12px.

The overview now responds to the available main-content width, so the sidebar cannot inadvertently force a laptop into an oversized single-hero layout. At 780px of content width, the lesson sits beside homework, attendance, and performance. Compact screens retain two smaller metric cards, with the lesson and performance spanning both columns. At intermediate widths, the supporting records can sit side by side. At the smallest width, they stack. Announcements and tuition use compact icon-and-text rows instead of another pair of large metric cards.

```
Regular:                       Compact:
Lesson     Homework Attendance Lesson
Lesson     Performance         Homework Attendance
Updates    Tuition             Performance
                               Updates
                               Tuition
```

No extra decorative section or redundant summary was added. The live data, routes, and financial workflows retain their behavior.

## Motion findings and changes

Previously, `usePageEntrance` only ran for `no-preference`, so reduced motion removed the entrance completely. Reduced-motion CSS also removed all card transition feedback, while the shared sheet retained a 500ms slide and some Tailwind hover translations remained active.

- Default entrances: a 10px GSAP translation with a subtle 0.8-to-1 opacity change over 320ms, with up to 90ms of stagger.
- Reduced entrances: a simultaneous 140ms opacity change, without translation or stagger. Records remain readable throughout.
- Progress: normal mode animates the bar; reduced mode immediately shows its actual value.
- Navigation: normal mode moves the highlight; reduced mode places it immediately at the selected item with a 140ms fade. Resize observations do not replay the fade at an unchanged position.
- Hover: preserve color, border, and shadow feedback; remove translation in reduced mode, including Tailwind's separate `translate` property.
- Sheets: 300ms opening / 200ms closing by default; 140ms fades in reduced mode, preserving Radix's exit lifecycle.
- Accordions: reduced mode changes expanded height and chevron direction immediately.

GSAP's media contexts and React cleanup revert animations when preferences change or components unmount. Essential loading indicators and unrelated animations are not globally disabled.

References used: Apple Design skill `references/hig/motion.md` (brief, purposeful, cancellable motion), `accessibility.md` (replace spatial transitions with fades), and `layout.md` (adapt to available space); [GSAP matchMedia documentation](https://gsap.com/docs/v3/GSAP/gsap.matchMedia()/) for preference changes and automatic reversion.

## Verification

- Signed into the supplied student account in the local portal; checked the overview, attendance navigation, and mobile drawer dismissal.
- Browser inspection confirmed the current portal browser had `prefers-reduced-motion: reduce` off.
- Eleven browser harness assertions passed: default entrance, preference change mid-animation, reduced translation/fade/progress behavior, release of inline styles, navigation alignment in both modes, unmount cleanup, and visible remount.
- The harness simulates `matchMedia` change events for the real production hooks. It does not emulate the OS setting or CSS media queries. Sheet/accordion reduced rules were source-reviewed; native reduced-motion visual verification remains a rollout check.
- 223 unit tests passed; TypeScript and targeted ESLint passed; production build passed.

To repeat the hook regressions with Vite running, temporarily copy `scripts/motion-check.html` to `public/motion-check.html`, open `/motion-check.html`, and click **Run motion checks**. Remove the temporary public file afterward and before building. The TSX fixture uses synthetic records and makes no backend requests. Never put credentials into it.


## Popup audit and follow-up

Removed the decorative dot next to the selected workspace item; the existing selected surface, text weight, and `aria-current` remain.

The notification bug was a mixed foreground palette: Radix's highlight used the brand accent background and light foreground, but body and timestamp spans kept slate colors. Portalled surfaces also do not inherit `.learning-workspace` styles. Shared dropdowns, selects, popovers, dialogs, and alert dialogs now carry their own pale-blue selection tokens with dark text, plus a dark-theme pair. Notification metadata uses the popup's semantic secondary text color. The language checkmark now follows the readable foreground instead of the background accent.

Notifications are limited to 640px or the available viewport height, whichever is smaller. Only the messages scroll; the title and actions remain visible. Shared dialogs keep 16px viewport margins, a bounded scroll area, a 44px close target, and consistent corners. The backdrop preserves page context. Removed the large dialog entrance translations; reduced mode uses the same short opacity-only lifecycle as sheets across shared popup primitives.

Visually checked the live notification menu and its highlighted state, account settings and password form, language menu, and mobile drawer. At 320×568 the password dialog measured 288×536 at (16,16), with a scrollable 600px interior. Keyboard focus remained inside the dialog and Escape dismissed it. Shared primitives for staff dialogs, selects, popovers, and confirmation alerts were source-audited; staff-only transaction flows were not exercised with the student account. No credentials or financial records were changed.
