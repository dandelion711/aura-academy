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


## Animation audit implementation — 2026-10-14

Implemented all six audit findings and both optional record reveals.

New behavior:

1. Clickable student tiles enter along GSAP's exact path. Hover changes border/background/shadow without lifting the tile. Neither CSS transform nor opacity transitions compete with the entrance tween, including reduced mode.
2. Staff overview metric cards also retain border/shadow feedback without hover lift, preventing the entrance from suppressing and then revealing that lift.
3. Status-mix charts render their full geometry immediately on mount and update immediately on every response. Totals, legends, and sectors use the same current data; the 400ms start delay, 1500ms draw, and animation-gated data queue are removed.
4. Cohort cards and enabled payment-calendar dates retain a 2px hover lift only with a fine pointer capable of hover. Reduced motion removes their translation while retaining color/shadow feedback.
5. Expandable record-section chevrons change direction instantly under reduced motion.
6. Staff “Needs attention” records remain mounted through collapse. Opening/closing and rapid reversal interpolate from the current height over 200ms with the existing ease-out token. Changes to content size retarget the height. Closed/closing records are inert and hidden from accessibility APIs. Reduced mode changes height instantly and cancels running height motion. Accordion headers transition only colors instead of arbitrary properties.
7. The notification invitation enters over 250ms and exits over 180ms using the existing ease-out token. CSS transitions preserve the current frame when dismissal interrupts entry. Reduced mode uses 140ms opacity-only entry/exit. A 200ms fallback removes a closing invitation if no transition event arrives.
8. Modal exits keep their 160ms lifecycle but use the existing ease-out token. Reduced popup and sheet exits keep their 140ms fade with the same token.
9. Pointer/touch disclosure fades newly revealed records from 0.8 to 1 opacity over 140ms, without movement or stagger. It applies to lesson/homework history, payment/earning history, schedules, and updates through shared expandable sections.
10. Pointer/touch “Load more” fades only appended records over 140ms in both expandable and paginated sections, including table rows and grid cards. Existing rows remain unchanged, and scroll position is preserved. This also covers announcement feeds, billing accounts, and student/teacher directories.
11. Keyboard disclosure/pagination and automatic filtering/data updates show records immediately without replaying record fades. Initially open sections do not add a second record fade on top of page entrance.

Verification: 27 browser harness assertions passed, including tile tracking, live preference changes in hooks, cleanup/remount, record reveal, append-only pagination, scroll stability, keyboard activation, filtering, immediate chart totals/geometry, accordion reversal and accessibility, and invitation interruption/removal. TypeScript, targeted ESLint, and production client/server build passed. The temporary public harness HTML was removed and excluded from the build.

The harness uses synthetic records and simulated media-query events for JS hooks. It does not change OS preferences or exercise production accounts. CSS reduced-motion rules were source-reviewed; real-device motion/hover checks and cross-browser frame profiling remain unverified.

## Widget loading completion — 2026-10-15

Shared student and staff widget boundaries resize from their measured loading height to their loaded height with React Spring (`@react-spring/web`). The near-critically damped default preset uses mass 1, tension 170, and friction 26, with no clamping and 0.01px precision/rest velocity. This replaces the stiff clamped spring, which cut off momentum at the target. The resize accelerates from rest and naturally slows into position before height returns to natural layout. Spring updates write height directly without rendering records every frame. Text is never scaled, and loaded controls are interactive throughout. Already loaded widgets and subsequent data refreshes do not replay the effect. Unmounting, width changes, and switching to reduced motion stop the spring and its observers.

The card and its content frame stay mounted. Until ready, the frame is hidden and empty; complete live content mounts beneath the separate loading overlay, which fades in opacity without scaling. Active springs follow late DOM content, image loads, and font changes. A shared measurement pass temporarily removes all active cards' fixed heights, reads the final automatic layout, and restores all current heights before paint. Springs then target this consistent layout, preserving velocity when real content changes. All active cards release their heights together once settled. Measuring or releasing one card against its still-animating neighbors caused a feedback loop in row-spanning grids; the regression previously reversed direction four times and kept animating, and now settles without reversals. The earlier reproduced 140px jump from late records remains fixed, with a 0px handoff.

Loading widgets show a rotating circle over blurred snippets made from the portal's existing demo courses, lesson schedules, attendance records, scores, and announcements. Preview blur is 16px at 50% opacity so text and large metrics remain unreadable while loading. The lock sprite and its badge are removed. Preview records remain inert and hidden from accessibility APIs, and incomplete live data stays unmounted. Successful loading dissolves the cover while up to six visible content groups emerge independently from a 6px fog and an 8px vertical offset. Groups use 280ms ease-out animations with 30ms stagger; existing layout markup stays intact. Decorative layers and nested widgets are excluded. Oversized groups skip blur, bounding filtered layers. Afterward, the cover unmounts and all fragment filters/transforms are released. Failed loads retain a clear retry state. Reduced motion uses immediate sizing and a 140ms opacity-only cover fade; high contrast and reduced transparency omit the decorative preview.

The motion harness includes 28 widget assertions covering preview data, circle-only loading, errors/retry, independent fog fragments and intermediate blur, cleanup, spring growth/shrinkage, late records, persistent content frames, opacity-only overlays, subpixel settling before natural layout restoration, immediate interaction, grid rows, cached content, reduced motion, and responsive width changes. Row-spanning grid regressions check one-way height and row movement, simultaneous release, and final automatic geometry. All 55 assertions passed in Chrome at 1440×900, 390×844, and 844×390. The harness scrolls entrance fixtures instantly into view before replaying their motion, since production entrances intentionally skip offscreen content. Record checks wait for actual animation completion. Tests use synthetic content without accounts or backend writes; preview and assembling frames were visually inspected.

### Coordinating loading and workflow entrances

Card-shaped widget boundaries retain their GSAP entrance markers. Navigation gets one entrance opportunity: if visible loading covers or resize springs are active, GSAP skips that entrance instead of waiting for them. Data and resize completion are no longer observed as entrance triggers. Closing windows use a snapshot outside the live frame, so both window directions gate the entrance. Cached data enters immediately when no transition is active; later data refreshes do not replay the entrance. Deferred navigation animations remain scoped to their GSAP media context and cancel on navigation or unmount.

Verification: all 62 motion harness assertions passed at desktop, phone, and landscape sizes, including deferred entrances, style cleanup, and unmount while waiting. All 83 workflow navigation assertions passed across student, teacher, and admin previews. Frame sampling of a real preview-account open/back cycle found no GSAP entrance transforms during the window transition, with entrances running afterward in both directions.

## Overview widget navigation — 2026-10-15

The clicked widget detaches into a floating surface, gains elevation as the overview recedes, and grows to fill its workflow. The toolbar and sidebar remain stationary, visible, and interactive. Back reverses into the same widget and restores scroll and focus. Student homework, attendance/schedule, performance, announcements, and billing use the transition, as do staff overview navigation cards. Sidebar navigation without a widget origin retains its usual entrance.

Research: Apple's [Designing Fluid Interfaces, WWDC18](https://developer.apple.com/videos/play/wwdc2018/803/) describes interruptibility, symmetric spatial paths, directional stretch during app launch, and spring response/damping. [Enhance your UI animations and transitions, WWDC24](https://developer.apple.com/videos/play/wwdc2024/10145/) demonstrates a tapped cell morphing into the incoming view, stable source matching on return, and continuous retargeting. Reference video frames were inspected. Apple does not publish SpringBoard's complete launch implementation or exact tuning; this is a web interpretation of those documented principles.

The previous static page reveal through an expanding clip is replaced by one moving window containing both the source snapshot and the live destination. Bounds grow ahead of center travel so the card first advances toward the viewer. Separate, critically damped React Spring values use 0.4s and 0.46s frequency responses, with no clamping and 0.001 precision. Retargeting preserves the current values and velocity. An inverse content transform keeps text and charts uniformly scaled despite changing window proportions; corner correction preserves the visible radius. Source content fades out before the destination becomes readable, avoiding doubled labels. A static shadow layer fades in/out while the overview recedes to 97.5% and dims slightly. Updates bypass React renders.

Snapshots are inert and hidden from assistive technology; IDs and SVG paint/clip references receive a separate namespace. The original widget leaves a gap in the background until it returns. Keyboard and reduced-motion navigation use a 140ms fade. Scrolling, resizing, preference changes, unrelated navigation, and unmounting release temporary layers/styles. Widget returns disable the router's automatic scroll reset so its smooth scroll cannot compete with the saved overview position. Menu focus is preserved when motion completes.

Reviewed the linked claudedesignskills repository, including Motion/Framer Motion and lightweight 3D effects. The existing React Spring skill and dependency provide the necessary physics; no additional library or skill installation was needed.

Verification: preview-account browser checks cover desktop (1440×900), phone (390×844), landscape (844×390), teacher, and admin. They check both directions, rapid reversal/reopening, saved scroll and focus, stationary interactive chrome, inert snapshots, unique SVG IDs, reduced-motion preference changes, browser Back, keyboard activation, and cleanup. Three geometry tests check source/destination bounds, uniform content scaling, and growth before travel. Intermediate desktop/mobile frames were inspected. Physical iOS hardware has not been checked.

Final verification: 83 navigation browser assertions and all 462 unit tests passed, along with TypeScript, targeted ESLint, and the production client/server build. The browser suite also opens the account menu during expansion and confirms the animation leaves its focus intact.


## Cursor light and rim reflection — 2026-10-15

Widgets and clickable cards share one cursor light. The hovered card has a soft interior glow; neighboring rims reflect the same light position, including while the pointer crosses the gaps. The reflection falls away naturally with distance. Cards retain their geometry. The reference is Microsoft's Fluent Reveal lighting, described in the [Windows UI team's lighting implementation](https://blogs.windows.com/windowsdeveloper/2017/07/19/new-lights-propertyset-interop-xaml-visual-layer-interop-part-two/). This is a web interpretation of the light response.

`SurfaceGlow` owns a single decorative, inert host outside widget DOM. Each nearby visible surface gets a clipped light layer with two static textures: a 360px interior light and a 280px reflection masked to a 1.5px rim. Every texture samples the same viewport pointer position, so facing edges align across gaps. Only the hovered surface shows the interior texture. White surfaces use blue light; navy surfaces use a white/cyan reflection. Opacity transitions use 200ms `ease`, including newly created layers through `@starting-style`. Interior glow and rim layers fade in and out. Outgoing layers stay mounted through the opacity transition, including when switching interaction groups. Quick re-entry cancels removal and reverses the transition from its current brightness; completed fades release the layer. A 250ms fallback covers missing transition events, and unmount cleanup cancels pending timers.

Visible card geometry is cached per interaction group. Pointer events coalesce into one animation frame, and ordinary movement updates transforms without React state or new card measurements. Only rims within 140px participate, with at most eight simultaneous layers and priority for the hovered card. Nested card ancestors are excluded. Dialogs and explicit `data-surface-glow-group` containers isolate their lighting. Rounded corners and scroll clipping bound each reflection. Snapshot DOM never contains glow layers.

Existing widget/card markers share the controller; other full-card actions opt in with `surface-hover`. Loading, resizing, disabled, hidden, inert, and transitioning surfaces are excluded. Scrolling, resizing, keyboard input, blur, preference changes, relevant DOM updates/removal, and image/font loading clear stale lighting. Reduced motion keeps a stationary centered light on the hovered card and omits proximity tracking. Touch, forced colors, increased contrast, and reduced transparency disable the effect.

Verification: inspected the real overview with simultaneous facing-rim reflections across the homework/attendance gap. All 47 assertions in `scripts/test-surface-glow-browser.mjs` passed, including shared source alignment, gap lighting, distance falloff, unlit neighboring interiors, loading/disabled neighbors, dialog isolation, cached geometry, group removal, reduced motion, touch, clipping, and click behavior. Fade checks sample intermediate entrance/exit brightness, verify layer reuse and continuous reversal, check crossfades between groups, and confirm removal after opacity settles. All 130 widget-navigation assertions passed across desktop, phone, landscape, teacher, and admin previews. TypeScript, targeted ESLint, formatting, and the production client/server build passed. Physical-device frame profiling remains unchecked.


## Widget transition handoff and canvas — 2026-10-15

Returning to overview now skips its GSAP page/card entrances, including sidebar and browser Back returns without a recorded widget origin. A per-view entrance policy remains stable across data refreshes. Opening a widget signals its GSAP context at 50% of the expansion spring. Ready visible cards animate while the window is still moving; if visible loading/resizing is still active at that moment, the GSAP entrance is consumed and skipped. Finishing the zoom or receiving late data cannot replay it. Ordinary navigation also skips its entrance when loading/resizing is active instead of replaying after completion. Reduced-motion and keyboard widget navigation retain the window fade without a second entrance.

The greeting reads the browser clock through React's `useSyncExternalStore`. Server rendering/hydration keep the existing fallback; subsequent client mounts read the current greeting synchronously. This prevents the overview snapshot changing from the time-based greeting to “Welcome back” during a return. Existing minute, focus, and visibility updates remain.

The moving mask now always paints the workflow canvas. Previously it inherited the clicked card's white background, exposing broad white gutters when the workflow was wider than its centered 1440px content. Card color stays confined to the source snapshot. Snapshot ID-reference rewriting also avoids repeatedly scanning every ID against unrelated DOM attributes, and removes decorative snapshot layers before traversal.

Verification: 130 full-portal browser assertions passed in Chrome at 1920×1080, 1440×900, 390×844, and 844×390, plus teacher/admin previews. New assertions cover greeting identity in both directions, midpoint GSAP timing, canvas gutters, and absence of overview entrance replays. The standalone motion harness passed all 63 assertions in both Chrome desktop/phone and WebKit desktop, including ready-at-midpoint and late-data-skip cases. All 473 unit tests, TypeScript, targeted ESLint, and the production build passed. The temporary public harness page was removed before building.


The midpoint path observes only the frame's phase marker, avoiding a mutation observer over its records. Full portal checks in headless WebKit could not bootstrap the preview (both Vite and the local Worker preview); the 63 passing WebKit checks above refer to the standalone motion harness, not a complete Safari portal run.

## Scrollbar and returning card shadow — 2026-10-15

The opening window now preserves its natural document height with a temporary flow placeholder. A ResizeObserver follows destination content sizing independently of spring frames. The portal reserves a stable native scrollbar gutter, and the moving window measures its actual flow width rather than `innerWidth`, which can include that gutter. The document therefore retains its scroll height during expansion, and releasing the fixed window does not narrow the page. Completion, interruption, unrelated navigation, and unmount disconnect the observer and remove the placeholder.

Returning cards now carry their resting shadow outside both the rounded mask and the scaled workflow window. Previously the mask clipped the source card's outer shadow while the floating elevation faded away, leaving the real overview card's shadow to appear at cleanup. The separate contact layer uses the source's computed shadow and original dimensions, fades in as the lift shadow recedes, and meets the real card at the same scale. Spring updates change only its transform and opacity; its blur is static. Source snapshots also preserve their actual radius and shadow.

Verification: 195 Chrome browser assertions passed across four student viewport sizes, teacher/admin previews, and a dedicated 16px native scrollbar fixture. Frame sampling checks constant document width/scroll height, destination height preservation, matching animated/settled workflow widths, the returning contact shadow before cleanup, original shadow dimensions, and complete temporary-layer cleanup. Landing and resting screenshots were inspected. All 473 unit tests, TypeScript, targeted ESLint, and the production build passed. These latest portal checks use Chrome on macOS; full Safari portal verification remains subject to the preview bootstrap limitation above.
