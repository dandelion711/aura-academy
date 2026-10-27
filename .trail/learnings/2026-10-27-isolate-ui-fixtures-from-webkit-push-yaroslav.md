---
title: Isolate UI fixtures from WebKit push services and preserve wallpaper integration
author: Yaroslav
date: 2026-10-27
branch: codex/student-glass-polish
touches:
  - scripts/test-glass-polish-browser.mjs
  - scripts/test-glisse-browser.mjs
  - scripts/glisse-browser-fixture.mjs
  - src/components/ui/portal-glass.css
  - docs/student-glass-controls.md
---

## Decided
The student UI fixture tests block service workers in both Playwright engines. This follows Playwright request-interception guidance and keeps the synthetic backend independent of cached app requests. WebKit 26.5 passes the focused four-width glass matrix and two classic widths with this isolation. The production worker and push behavior are unchanged; these tests do not certify real Safari push or offline support.

The polish and newer wallpaper branches must be combined before updating the checkout a developer's Vite process actually serves. Glass keeps the fixed blue wallpaper outside widget snapshots, white widget interiors, transparent heading containers with white shadowed text on wallpaper and dark text inside widgets. Reduced-transparency and increased-contrast preferences retain a solid pale canvas and dark titles. Update the wallpaper regression's back-button selector for floating chrome.

Synthetic response headers allow PostgREST schema/range headers. Only emit Content-Range when a count exists; a fabricated zero count on a profile response is misleading.

## Tried and ruled out
Authenticated, preview, classic and reduced-motion portal probes froze in the local automated WebKit runtime. Removing external CSS and disabling glass did not resolve it. Blocking service workers or omitting the pushManager API in the diagnostic context allowed the portal to load. A separate tiny page with an empty worker and no Aura code reproduced the freeze specifically at PushManager.getSubscription(), with Notification.permission default; registration and an immediate update alone both worked. This is evidence of a local browser push-service problem rather than an Aura authentication or Glisse rendering failure.

Trail check flagged 20 lexical matches in historical assessment/performance reports. They describe earlier findings and rejected approaches; the merged source retains stationary anchors, launch-origin-based widget surfaces, stationary wallpaper and the safe preview test fixtures. The reports are historical evidence and are not reintroductions of those rejected approaches.

## Watch out
Do not use a passing worker-blocked UI test to claim Safari service-worker, push, offline, physical-device frame rate or full accessibility coverage. Do not patch production authentication or disable production push to make this local automated runtime pass. An existing Node preview server caches the built asset manifest: stop it before rebuilding and restart afterward, otherwise stale hashed-asset 500s can masquerade as browser regressions. Recheck a served checkout is clean before fast-forwarding it; preserve newer user work by merging, never resetting.
