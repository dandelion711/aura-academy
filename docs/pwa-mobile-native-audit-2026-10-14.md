# PWA mobile-native audit — October 14, 2026

The initial audit found six mobile interaction issues and one layout cleanup. The findings below describe the implementation before the fixes; their line numbers record that audit snapshot. The implementation section tracks the completed changes and checks. This work uses the [mobile-native skill](/Users/aroslavdolzenkov/.codex/skills/mobile-native/SKILL.md) and does not certify behavior on physical devices or production deployment.

## Findings

### 1. P2 — Input zoom protection excludes landscape phones and tablets

[styles.css:1392](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/styles.css:1392) applies the 16px input minimum only below 768px. [input.tsx:11](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/ui/input.tsx:11) and the shared textarea switch to `md:text-sm` above that breakpoint.

Computed login email/password sizes were 16px at 390×844, but 14px at both 844×390 and 820×1180. Those wider touch layouts still need the skill's protection against Safari focus zoom. Apply the minimum independently of width, preferably to all editable fields; at least cover coarse pointers. Keep pinch zoom enabled. Confirm focus and blur on a landscape iPhone and iPad.

### 2. P2 — Custom hover effects apply on touch devices

[styles.css:215](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/styles.css:215), lines 341, 380, 394, 409, 459, 713, and 816 define hover effects outside capability queries. Portal cards move upward, their arrows move sideways, and account/performance/certificate surfaces change appearance.

A forced `:hover` on a portal card changed its transform to `translateY(-2px)`, border to `#b5cbdc`, and arrow translate to `3px` while the browser reported `(hover: hover) = false` and `(pointer: coarse) = true`. This proves the styles apply without hover capability; actual sticky tap behavior still needs hardware. Gate the effect rules with `(hover: hover) and (pointer: fine)`, retaining base and reduced-motion styles outside that gate. Tailwind utility variants already have a hover media query; they are not the same defect. [Tailwind v4 documentation](https://tailwindcss.com/docs/upgrade-guide#hover-styles-on-mobile).

### 3. P2 — Password visibility has a 16×16px hit target

[login.tsx:189](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/routes/login.tsx:189) sizes the visibility button only through its `h-4 w-4` icon. Browser measurements confirmed a 16×16px button at all three viewport sizes.

Keep the icon small inside a centered 44×44px button. Adjust its right offset and the input's right padding together so the target remains inside the field and does not cover editable text.

### 4. P2 — Primary controls have no immediate press feedback

[button.tsx:8](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/ui/button.tsx:8) provides hover and focus states, but no active state. The only shared custom active feedback is scoped to popup buttons at [styles.css:1089](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/styles.css:1089). Sign-in, portal navigation, and dashboard controls fall outside that selector.

Forcing `:active` on an enabled sign-in button left its background, transform, translate, and shadow unchanged. The main app already suppresses browser tap highlights, making this missing feedback more noticeable. Add a subtle active color or press treatment lasting 100–160ms, respecting reduced motion. Keep actions on click; pointer-down is for feedback, not early submission.

The standalone [offline.html:9](/Users/aroslavdolzenkov/Downloads/aura-university-sol/public/offline.html:9) does not import Tailwind's preflight. Its retry control computed a blue tap highlight and `text-size-adjust: auto`. Give that page its own transparent tap highlight, `-webkit-text-size-adjust: 100%`, and explicit active feedback.

### 5. P2 — App scroll surfaces allow scroll chaining

[styles.css:1413](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/styles.css:1413) explicitly preserves root vertical overscroll. The scrollable mobile navigation at [styles.css:297](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/styles.css:297) has no containment. The scrollable install/notification invitations at line 1443 likewise omit containment. Browser checks confirmed `overscroll-behavior-y: auto` on the document, body, and navigation sheet.

At scroll boundaries, those surfaces leave browser edge behavior available; app-root overscroll can permit Android pull-to-refresh. Use `overscroll-behavior: contain` on the inner app scroll surfaces. If refreshing the portal through a pull gesture is unintended, suppress root overscroll for the app routes while preserving the marketing site's document scrolling. Radix's scroll lock may block background input while the sheet is open; this audit did not establish a background-scroll leak. Verify gesture behavior on hardware. [MDN overscroll behavior](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/overscroll-behavior).

### 6. P2 — Browser chrome color differs from the page surface

[\_\_root.tsx:41](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/routes/__root.tsx:41) declares navy `#173c5a`. The certificate route inherits it despite a light header; measured header color was `rgba(248, 250, 249, 0.85)`. Login and the offline page also use light backgrounds with navy theme metadata. The portal correctly overrides its theme to `#f3f6fa`.

Choose route-specific theme colors matching the top surface and align the manifest's launch colors with the intended portal startup screen. A separate dark theme-color is needed only if a dark appearance is actually supported; CSS dark tokens alone do not establish that feature. Validate OS chrome and launch appearance in an installed app. [MDN theme-color](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/theme-color).

### 7. P3 — Landscape safe-area padding is applied twice

[styles.css:1348](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/styles.css:1348) pads the body's inline edges using safe-area insets. The mobile portal toolbar and main add those insets again at lines 273–282.

For a 44px left inset, a portal child starts 44px inside the body and then adds `max(16px, 44px)` padding: 88px before its content. That also insets the sticky toolbar's painted surface. Assign safe-area ownership to the app chrome/content or the body, rather than both. This is source-derived; nonzero insets were not reproduced in Chromium emulation. Check landscape on a notched phone. [WebKit safe-area guidance](https://webkit.org/blog/7929/designing-websites-for-iphone-x/).

## Existing strengths and remaining device checks

- The viewport includes `viewport-fit=cover` and leaves user zoom enabled.
- App shells use `100dvh`; `.min-h-screen` is overridden accordingly. The offline/startup pages use `100vh` only as a fallback before `100dvh`.
- Portal toolbar/navigation/main, notices, and invitations account for safe areas.
- Dialogs use visual viewport height and offset, limit their height, and contain overscroll. Invitations hide when the existing keyboard heuristic detects an open keyboard.
- Tailwind preflight supplies transparent tap highlights and `-webkit-text-size-adjust: 100%` for the main app; browser styles confirmed both.
- The manifest includes standalone display, a portal start URL, regular/maskable icons, and an Apple touch icon. The worker separates the public offline fallback/assets from private account HTML.

Control styles currently compute `touch-action: auto` and `user-select: auto`. Add `touch-action: manipulation` and selection/callout suppression where appropriate for controls, keeping content copyable. No actual tap delay or long-press selection was established in this audit. [MDN touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action).

The viewport does not set `interactive-widget=resizes-content`. Existing visualViewport handling is a meaningful alternative for dialogs, so absence of that meta value is not by itself a confirmed keyboard defect. Test login, settings forms, notices, and invitation visibility with the software keyboard open. If adding that value, revisit the keyboard heuristic: `innerHeight - visualViewport.height` can stop shrinking when both viewports resize. [Chrome keyboard viewport behavior](https://developer.chrome.com/blog/viewport-resize-behavior).

No mounted carousel or custom drag interaction was found in the reviewed routes; unused UI primitives do not establish a live gesture bug. Browser detection used to select installation instructions is distinct from sniffing devices to implement touch layout.

## Validation

- **Passed:** 61 tests covering PWA utilities, installation, Android compatibility, and worker behavior (`pwa.test.ts`, `pwa-install.test.ts`, `pwa-android.test.ts`, `test-pwa-worker.mjs`).
- **Passed:** focused Chromium probes at 390×844, 844×390, and 820×1180; login field/control measurements; portal/sheet computed styles; forced hover/active states; certificate theme metadata; standalone offline-page defaults.
- **Incomplete:** `test-pwa-experience.mjs` timed out waiting for the English language menu at line 140 on a fresh dev server. The original server on port 8080 also had a stale TanStack adapter import that prevented hydration; a separate server on 8096 restored hydration for the focused probes. Neither run is a passing full experience suite.
- **Unverified:** physical iOS/Android installation, Safari focus zoom, real tap/long-press behavior, edge gestures, nonzero safe-area insets, software keyboards, OS status bars, and push delivery. Test installed mode, landscape, and an older phone before accepting mobile completion.

## Implementation — October 14, 2026

All seven findings are addressed in the source:

- Editable fields have a width-independent 16px minimum; shared input/textarea components no longer switch to 14px at the desktop breakpoint.
- Custom hover effects require both hover support and a fine pointer, including the reduced-motion and contrast variants. Desktop hover remains available.
- The password visibility button has a 44×44px target, stays inside the input, and retains its existing accessible label.
- Enabled controls show press feedback. Shared buttons fade subtly over 120ms using the existing design's CSS approach, with no spatial movement. Controls use `touch-action: manipulation` and suppress label selection/callouts; reading content remains selectable.
- App roots suppress vertical overscroll. Navigation, the sidebar's scroll container, and invitations contain their scroll. Marketing pages retain normal document scrolling.
- Route metadata matches the page surfaces. Manifest and startup colors use `#f3f6fa`; the standalone offline page has its own matching theme color and mobile CSS baseline.
- The portal body no longer duplicates the safe-area gutters applied by its toolbar and main content.

The existing browser tests were brought up to date: installation help now checks the current wording, toolbar checks verify non-modal menus dismiss on scroll while settings dialogs lock it, and synthetic Apple guidance prepares a mocked same-origin handoff. These fixtures do not establish real session transfer.

Implementation validation:

- 61/61 PWA utility, installation, Android compatibility, and worker tests passed.
- TypeScript passed. Lint on changed TypeScript and test scripts had no errors; the existing shared-button Fast Refresh export warning remains. Formatting and diff checks passed.
- The Yandex production build passed.
- Production PWA browser checks passed: installation guidance, offline recovery, private-cache exclusion, safe notification navigation, and worker update lifecycle.
- Production startup checks passed, including missing JavaScript/CSS, reduced motion, local fonts, and student/teacher startup.
- The production experience suite passed: bounded layouts, install prompt retry/cancellation, Apple guidance, persistent dismissal, account/app settings, notification consent, invitation visibility, and insecure-LAN diagnosis.
- Toolbar browser checks passed at desktop, portrait, and landscape sizes, covering pointer/keyboard menus, scroll dismissal, modal scroll locking, and restoration.
- Focused Chromium checks passed at 390×844, 844×390, 820×1180, and 1440×900. They exercised the password toggle, input sizing, press states, touch/desktop hover, reduced motion, scrolling, route metadata, offline controls, and manifest colors. Simulated 44px horizontal safe-area variables produced one gutter and a full-width toolbar.

Physical iOS/Android checks are still required for Safari focus zoom, real tap/long-press behavior, pull-to-refresh and rubber-banding, actual notches, software keyboards, and OS launch/status-bar appearance. Deployment was not part of this implementation.
