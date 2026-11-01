# Glisse update — November 1, 2026

Updated the exact dependency pin from **0.4.3 to 0.5.0**, the npm `latest`
version checked on November 1. Both npm and Bun lockfiles use the published
0.5.0 integrity hash. No deployment is included.

## Upstream update log

There are no published [GitHub releases](https://github.com/0kzh/glisse/releases).
The maintainer's [0.5.0 release commit](https://github.com/0kzh/glisse/commit/433fc17147609551c276f684006520b48e41ddab)
describes the new segmented control, optional tab icons, and lens effects for
held switches, sliders, and tab selections.

The npm package was published from commit
[`46be5ba`](https://github.com/0kzh/glisse/commit/46be5ba07b60eb507e887ff338ded7840576a79f).
The complete [0.4.3-to-0.5.0 source comparison](https://github.com/0kzh/glisse/compare/61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb...46be5ba07b60eb507e887ff338ded7840576a79f)
also includes a new glass lens/rim renderer, runtime glass settings, dispersion
controls, and fixes for tab label rendering on dark backgrounds.

## Application behavior

Existing Glisse buttons, menus, styles, and the upstream Glass fallback now use
0.5.0. No new segmented controls or tabs were added to the application.

Large static panels continue to use Aura's existing worker renderer, adapted
from 0.4.3. This preserves its established appearance, lazy scheduling, cache,
and off-main-thread pixel generation. Those panels do **not** adopt the new
0.5.0 glass lens/rim algorithm. The fallback does use the new upstream renderer.

Previously, pixel tests extracted private functions from the installed package.
That failed after 0.5.0 changed the private implementation. The tests now compare
the worker with a frozen, unmodified 0.4.3 reference, retaining its MIT license.
This reference is test-only and is not bundled into the app.

## Validation

- Production Node build passed (`npm run build:yandex`).
- Worker displacement/rim maps match the 0.4.3 reference in 54 raw-pixel cases.
- Chromium startup checks passed at 390/320/768px @2x, including resized panels,
  locale loading and retry, failed worker loading, and absent Worker support.
- Chromium nine-control checks passed at 1440/390/320px, including keyboard
  focus, language switching, notifications, settings, navigation, calendar, and
  class selection.
- Chromium menu checks passed at 1440/768/390/320px, classic mode at 1440/320px,
  long notification scrolling, and notification error/retry states.
- WebKit passed the same four menu widths and two classic-mode widths. Its
  long-menu test stops at a Chromium-only CDP call. The broader nine-control
  suite timed out selecting a billing class at 1440px; a separate WebKit billing
  probe with settled startup selected the second class without browser errors.
  The full WebKit suite is therefore not a passing result.
- Changed-source lint and whitespace checks passed.
- Full type checking reports the same four exam-component errors with both
  0.4.3 and 0.5.0: missing `maxBitrate` in ExamMedia and unused imports in
  ExamWorkspace and StudentExamSetup.

Browser checks use synthetic student data and block service workers. They do not
establish real-device GPU performance, installed-PWA behavior, backend behavior,
or correctness of every application screen.
