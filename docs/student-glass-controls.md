# Student glass controls and classic appearance

The student interface supports `glass` (default) and `classic` through `usePortalAppearance`. A future accessibility or lower-effects setting can call `setPortalAppearance("classic")`; `setPortalAppearance("glass")` restores glass. The preference uses the browser key `aura-portal-appearance` and updates mounted controls without replacing authentication or student data. No settings toggle has been added yet.

Classic keeps the existing solid toolbar/sidebar, plain Radix menus, shared Button components and native class selectors. The original performance class-selection panel is retained for this appearance. Both login entry points and calendar actions also use the plain button path. Classic browser sessions do not request the optional `portal-glass-material` module, so they do not initialize Glisse springs or refraction surfaces. This prepares a reusable appearance; it is not a claim of a complete accessibility certification or a hardware-performance guarantee.

The server lays out the default appearance with plain button/surface fallbacks. `usePortalMaterialEnabled` resolves the browser preference before loading the optional material module, preserving server-rendered content without downloading Glisse for a classic session.

## Student layout

The glass view replaces the solid full-width toolbar with separate floating controls over the page canvas. A location capsule shows Learning center and the active screen. Below desktop widths it shares space with the navigation drawer button; on narrow phones the capsule gets its own row so the current screen name stays readable. The longer Learning center label is hidden at narrow widths while the current screen and accessible navigation name remain available.

The back arrow belongs to this capsule, outside the animated widget window. Previously it was inside the expanding window and inherited its clipping, scaling and sticky offsets. Now it remains stationary and can reverse navigation while the workflow is still opening. The original in-content back control remains in the classic toolbar layout.

Page titles have transparent backgrounds with white text and dark shadows over the fixed blue wallpaper. Workflows opened from a widget use dark title text over their white interior. Reduced-transparency and increased-contrast preferences keep a solid pale canvas with dark titles. Performance and both billing selectors use the heading row in glass mode: to the right when there is enough room, and below the heading when the row wraps. They are not separate glass cards.

## Motion and scrollbar handling

Glisse still calculates the press spring. Its inline scale/translation are reflected onto the inset visual face through a MutationObserver, while the outer button remains a stable native button and popup anchor. This keeps the spring feedback without making popup positioning follow every fractional press movement. A short independent scale entrance gives menus a small elastic arrival; reduced motion removes that spatial animation.

The document already reserves a stable scrollbar gutter. When Radix Select locks body scrolling, its extra body margin would reserve the same width again. The student workspace suppresses that additional margin and uses the same canvas color in the browser gutter. Tests compare page width and content position with the selector closed and open.

## Verification

`scripts/test-glass-polish-browser.mjs` exercises the actual application with synthetic accounts and intercepted backend requests. It checks transparent headings, floating chrome, back-button hit testing during widget opening, animated faces with stable anchor/popup measurements, unchanged layout when class dropdowns open, and class selectors inside the heading rather than a card. It covers 1440, 768, 390 and 320px, plus classic mode at 1440 and 320px. The classic checks also reject requests for the optional glass module.

The broader nine-control browser test and the widget-navigation regression suite remain separate checks. The navigation suite passes 199 assertions across desktop, phone, landscape, teacher and admin previews. It records transient snapshot text when the snapshot mounts, rather than waiting for a short-lived animation layer after other browser operations have completed. The merged navigation checks expect white workflow gutters and compare textContent in the temporarily transparent live overview with the visible snapshot greeting, matching the wallpaper transition design.

Verified in Chrome: the focused matrix at all four widths, classic mode at both widths, and the existing nine-control flows at 1440/390/320px. The desktop scrollbar checks run with Playwright's default `--hide-scrollbars` argument removed and a forced 16px native gutter, so the open/closed comparison exercises an actual reserved scrollbar rather than an overlay-only approximation. Type checking, targeted lint, 553 unit tests, and both production deployment builds pass.

The focused matrix also passes in Playwright WebKit 26.5 at all four widths and both classic widths. The nine-control suite passes in both Chrome and WebKit at 1440, 390 and 320px, including login, keyboard menu focus, notification actions, calendar subscription and class selection. UI fixture contexts block service workers, following Playwright's recommendation for request interception. With workers allowed, this local WebKit runtime freezes when `PushManager.getSubscription()` runs; the same failure reproduces on a minimal page with an empty worker and no Aura code. Removing the push-manager API from the diagnostic context also allows the portal to load. These results verify the tested UI flows in WebKit, while real Safari service-worker, push and offline behavior remain unverified. The production push implementation is unchanged.

The synthetic response headers explicitly allow PostgREST schema/range headers and only include Content-Range when a response has a count. This lets the Puppeteer wallpaper regression load the fixture correctly as well as the Playwright UI matrix.

The polish branch was merged with the newer main-branch wallpaper work before updating the checkout served by Vite. The fixed wallpaper remains outside widget snapshots, widget interiors remain white, sidebar navigation keeps wallpaper, and reduced-transparency mode retains its solid canvas. The wallpaper regression passes at 1440×900, 390×844 and 844×390, including open/close transitions, sidebar navigation and reduced transparency. During dismissal the live overview uses opacity zero, preserving its hit targets while the snapshot paints; visibility:hidden had blocked attempts to reopen a widget before dismissal finished.

Screenshots from the focused checks are written to `/tmp/aura-glass-polish/`. Browser-engine results and any limitations are reported with the change; these scripts do not establish physical-device frame rates or behavior in embedded browsers.
