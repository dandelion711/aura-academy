# Glass rendering optimization — October 29, 2026

The prior worker implementation still computed corner normals, refraction and lighting for every pixel. The new fast path fills the flat interior with the same neutral displacement and transparent highlight. Border calculations and pixel density are unchanged. The interior is conservatively inset by the largest of the corner radius, bezel and 4 CSS pixels; beyond that boundary the highlight rounds to zero in the existing 8-bit output.

GlassPanel also delays raster requests outside the viewport plus a 150px preparation margin. Nearby surfaces retain the 80ms resize debounce. Controls and content remain mounted. Existing lenses stay available for returns and transition snapshots. Browsers without IntersectionObserver retain eager generation; worker failures retain the original Glisse renderer when the panel approaches view.

## Measurements

Before: working tree at 7c7635f plus the pre-existing local startup reveal duration edit. After: the same tree plus this change. Standalone production builds, identical intercepted student fixture and English locale; no live backend changes. Startup probes use Chrome, 4x CPU throttling and 2x pixel density. Counts measure submitted work, not elapsed page speed.

| Viewport width | Initial raster requests before → after | Initial raster pixels before → after |
| -------------- | -------------------------------------- | ------------------------------------ |
| 390px          | 5 → 3                                  | 1,378,640 → 944,320 (31.5% less)     |
| 320px          | 5 → 3                                  | 1,157,400 → 768,440 (33.6% less)     |
| 1440px         | 7 → 7                                  | 2,909,964 → 2,909,964                |

The raw-map benchmark compares installed Glisse 0.4.3 to the optimized implementation with an in-memory canvas adapter. It checks all bytes in 54 size/density/shape combinations. Alternating runs with two warmups and seven measured repetitions at 358×300 @2x gave medians of 21.45ms before and 9.82ms after (54.2% less). This excludes PNG encoding, transfer, layout, paint and GPU compositing; it is not a page-load or frame-rate claim.

## Validation

- Production build, typecheck and changed-file lint pass; 566 unit tests pass.
- Scheduling browser test passes at 390/320/1440px with and without IntersectionObserver; scrolling initializes remaining panels and resizing updates the visible lens dimensions.
- Chromium and WebKit overview suites pass at 1440/768/390/320px: six surfaces, widget launch/return flows, keyboard focus and accessibility appearance fallback. Classic English and glass Russian/Chinese checks also pass at 320px.
- Production worker maps match upstream Glisse pixels at 390/320/768px @2x. Worker-error and no-worker fallbacks pass; failed, delayed and offline language-switch checks pass.

No physical-phone GPU measurement or deployed Lighthouse comparison was performed. These optimizations reduce proven raster work; the remaining cost of live backdrop filters and spatial transitions on real devices is not quantified here.

References consulted after Context7 reported a quota limit: [React effect cleanup](https://react.dev/reference/react/useEffect), [IntersectionObserver](https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver).
