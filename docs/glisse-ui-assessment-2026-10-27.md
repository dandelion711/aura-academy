# Glisse assessment for the Aura UI redesign

Reviewed 27 October 2026. Aura source: `55f783e`. Glisse source: `61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb`; published package: `glisse@0.4.3`.

## Recommendation

Use Glisse as a visual and interaction reference, with selective adoption behind Aura-owned components. Preserve the current behavioral foundations for routing, dialogs, menus, forms, accessibility, localization, and PWA startup. Keep learning records, tables, charts, homework, and other content on stable opaque surfaces. Reserve glass for a small number of navigation and floating control surfaces.

A wholesale replacement would probably increase rendering cost compared with the current portal. This is a prediction from the implementation, not a measured frame-rate comparison. The largest concern is Glisse's continuously synchronized DOM-copy refraction fallback in Safari and Firefox. The package download is comparatively modest.

This review adds documentation and measurements only. It does not implement or approve the redesign.

## Evidence and limits

Inspected the live [documentation and demo](https://glisse.kelvinzhang.ca), the upstream source and tests, the published npm artifact, and Aura's shared UI styles and motion code. Context7 did not resolve the actual Glisse library, so its own documentation and source were used. Context7 was also consulted for Tailwind; the official compatibility page supplied the concrete browser requirements.

Verified locally:

- Isolated production-style bundle sizes using esbuild 0.25.12, minification, ESM browser output, and React/React DOM externalized. The complete automatically injected Glisse CSS remains included in these JS sizes.
- Basic Node server rendering of all eight exports using React 19.2.5 and Node 25.9.0: Button, Glass, Input, Menu, SearchField, Slider, Switch, and TabBar all render without browser globals crashing the server.
- Contrast calculations from the actual default filled-button colors and white foreground, using WCAG relative luminance.

Not verified: browser frame times, CPU/GPU traces, energy consumption, actual mobile hardware, screen readers, hydration, long-running memory growth, production Aura integration, or a physical browser/device matrix. Looking at the demo on this desktop is not evidence of smoothness on a midrange phone. Upstream tests use jsdom with mocked media queries, ResizeObserver, and pointer capture; those tests do not establish real-browser rendering compatibility.

## What changes in rendering cost

| Area                | Aura now                                                                                                             | Glisse 0.4.3                                                                       | Assessment                                                                                         |
| ------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Portal cards        | `.learning-workspace .portal-card` explicitly uses `backdrop-filter: none` and an opaque white background            | Glass, Button, and Input attach refraction hooks                                   | Converting every card/control adds setup and filtering work                                        |
| Functional surfaces | Toolbar blur 18px, mobile navigation backdrop 8px, dialog overlay 5px; certificate sticky header 20px                | Glass default blur 3px plus generated SVG displacement; menu surface blur 22px     | Smaller blur radius alone does not imply cheaper rendering; Glisse adds other passes               |
| Hover light         | One shared pointer listener; geometry cached per interaction; at most eight lights; scheduled only on mouse movement | Press feedback writes local styles; glass also attaches refraction observers       | Aura already avoids a perpetual hover animation loop and disables pointer lighting on touch        |
| Motion              | GSAP page/nav motion, React Spring widget windows, CSS popup motion, WAAPI dialog height resizing                    | A small shared JS spring scheduler, CSS transitions, direct element style writes   | Both have main-thread work; neither gets automatic performance superiority from its library choice |
| Background copies   | Temporary inert snapshots during widget navigation                                                                   | Persistent synchronized background copies on the non-Chromium marked-backdrop path | Different lifetime and scaling behavior; avoid stacking both mechanisms on a busy dashboard        |

Aura references: [effective card styles](../src/styles.css#L362), [toolbar](../src/styles.css#L324), [SurfaceGlow](../src/components/SurfaceGlow.tsx#L108), [page entrance](../src/hooks/use-page-entrance.ts#L7), [navigation indicator](../src/hooks/use-navigation-indicator.ts#L5), [widget navigation](../src/hooks/use-widget-navigation.ts#L83), [dialog sizing](../src/components/ui/dialog-resize-frame.tsx#L4).

### Refraction setup and memory

Glisse generates displacement/highlight images with synchronous per-pixel canvas work, encodes them to data URLs, and builds SVG filters. Work scales with the element's pixel area; pixel density is capped at 2, which is a useful guardrail. Resize work is deferred through requestIdleCallback with a 500ms timeout, or a timer fallback. Generated lenses are reused for matching dimensions and parameters.

The cache and SVG filter definitions have no eviction or reference-count cleanup. Unmounting a glass element disconnects its observer but retains cached lenses. Many distinct responsive sizes, expanding panels, and navigation across differently sized surfaces can therefore accumulate retained resources. This is a retention risk demonstrated by the source, not a measured leak rate. Even the unfiltered Safari/Firefox path generates a lens to obtain its rim image.

See [refraction.ts, maps/lens/fit](https://github.com/0kzh/glisse/blob/61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb/src/internal/refraction.ts#L54).

### Safari and Firefox fallback

Glisse's browser selection uses `/Chrom(?:e|ium)\//` against the user agent. Chromium gets live `backdrop-filter` SVG refraction. Other agents look for nearby overlapping content explicitly marked `data-glisse-backdrop`.

If marked content exists, Glisse clones its entire subtree for each participating glass surface, inlines computed styles, watches mutations/resizes/theme changes, and runs a requestAnimationFrame loop that reads styles, animations, and geometry every frame. The loop continues while mounted even when the scene is visually still; it has no offscreen or reduced-transparency guard. This creates a plausible CPU, layout, memory, and battery cost as surface count and background complexity grow. Writes and geometry reads in this path can also require layout synchronization.

If no marked content exists, the fallback is blur plus a rim highlight, without the continuous copy loop. Selection lenses deliberately skip the copied-background path, so tab-lens fidelity also differs between engines.

A cloned subtree is not a browser screenshot. Canvas bitmap content is not copied by cloneNode; see [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Node/cloneNode). Glisse also removes all copied element IDs without rewriting SVG references. Complex charts, gradients, masks, live media, and other dynamic content need explicit fidelity tests before being used as a copied backdrop. A simple decorative image is a much safer candidate than a student table or performance chart.

See [copy creation](https://github.com/0kzh/glisse/blob/61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb/src/internal/refraction.ts#L370), [per-frame loop](https://github.com/0kzh/glisse/blob/61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb/src/internal/refraction.ts#L569), and [path selection](https://github.com/0kzh/glisse/blob/61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb/src/internal/refraction.ts#L600).

### Animation strengths and costs

Glisse's spring scheduler is shared and stops scheduling once its springs settle. Most press and tab motion writes transforms directly rather than rendering React every frame. Springs jump to their target when started with reduced motion or a hidden document. Those are good implementation choices.

However, springs still execute on the main thread. Menu morphing changes width/height, clip-path, and blur during the spring; slider progress drives a CSS `left` position and a React value update. These are not universally compositor-only animations. Aura also has existing layout-sensitive work such as dialog-height animation and widget snapshots, so replacing motion libraries alone would not resolve performance concerns.

See [spring scheduler](https://github.com/0kzh/glisse/blob/61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb/src/internal/spring.ts#L50), [menu morph](https://github.com/0kzh/glisse/blob/61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb/src/menu.tsx#L83), and [slider](https://github.com/0kzh/glisse/blob/61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb/src/slider.tsx).

## Download and server rendering measurements

Sizes use decimal KB. These are isolated component-import bundles, not changes measured in a complete Aura build. React is already present in Aura and was excluded. They cannot be summed because imports share code.

| Bundle            | Minified JS | Gzipped JS |
| ----------------- | ----------: | ---------: |
| Glass only        |    24.24 KB |    7.80 KB |
| Button only       |    27.48 KB |    9.12 KB |
| Switch only       |    17.24 KB |    5.03 KB |
| All eight exports |    43.97 KB |   14.31 KB |

The npm ESM file before this extra minification is 69,510 bytes, or 17,964 bytes gzipped. Importing even one component retains the library-wide CSS injection. The package has React/React DOM peers and no additional declared production dependencies. It can coexist with Aura's React 19 stack; adding it does not automatically remove GSAP, React Spring, or Radix.

The eight server-rendering checks passed, but styles are inserted into the browser document at module evaluation and skipped on the server. An SSR integration needs the exported stylesheet included in the initial document and a check for style duplication/order and hydration. A strict CSP also needs deliberate handling: the injected style element has no nonce API, and refraction uses inline styles and data images. This is an integration requirement, not a claim that Aura currently has a blocking CSP.

Raw measurements are in [glisse-measurements-2026-10-27.json](performance-audit/glisse-measurements-2026-10-27.json). For context only, Aura's [18 October login audit](performance-audit/login-performance-improvements-2026-10-18.md) measured a 236.6 KB gzipped initial JS set after locale-bundle separation. That historical login result is neither a current portal measurement nor a same-workload comparison with Glisse. Keep decorative UI out of the login/root entry when it is not needed there.

See [package](https://github.com/0kzh/glisse/blob/61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb/package.json), [style injection](https://github.com/0kzh/glisse/blob/61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb/src/internal/styles.ts), and [entry](https://github.com/0kzh/glisse/blob/61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb/src/index.ts).

## Environment compatibility

This table describes the inspected implementation and expected behavior. It is not a tested certification matrix.

| Environment                                                    | Expected path and suitability                                                     | Required work before adoption                                                                                         |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Modern desktop Chrome/Edge/Chromium derivatives                | Chrome-token agents take live refraction; best fit for a few small glass controls | Test scroll, clipping, nested filters, high-DPI screens, and busy navigation; SVG filters still have a rendering cost |
| Chrome on Android / Chromium Android WebView                   | Usually live path when the agent includes Chrome/Chromium                         | Profile a physical midrange phone; WebView versions and GPU budgets vary; provide a low-effects mode                  |
| Safari on macOS/iPhone/iPad and WebKit-based installed PWAs    | Blur/rim by default, copied-background refraction when marked content overlaps    | Prefer the simple path; test touch scrolling, virtual keyboard, safe areas, standalone mode, and background/resume    |
| Chrome/Firefox branded browsers on iOS                         | Agents using CriOS/FxiOS do not match Glisse's Chrome regex and take its fallback | Test the actual engine/agent combination; browser branding alone does not select the fast path                        |
| Firefox desktop/Android                                        | Fallback path, including copying when marked content is present                   | Check backdrop fidelity and idle CPU explicitly; avoid claiming identical visual output                               |
| Telegram/WhatsApp/other embedded browsers                      | Agent-dependent; old or constrained engines may only approximate the effect       | Default to simple surfaces and retain Aura's existing browser-handoff/auth flow                                       |
| Electron                                                       | Modern Chromium is a plausible fit                                                | Confirm bundled engine version; Glisse remains an in-page material and does not provide native window vibrancy        |
| Tauri                                                          | Depends on platform WebView: WebView2, WKWebView, or WebKitGTK                    | Use the actual engine's path; no cross-platform native material or performance guarantee                              |
| React SSR / TanStack Start                                     | Basic SSR passed for all exports                                                  | Verify initial CSS, hydration, route adapter, and both deployment builds after any integration                        |
| React Native                                                   | This DOM/CSS/SVG package is not directly compatible                               | Requires native components/materials or a WebView implementation                                                      |
| Older browsers / restricted rendering / JavaScript unavailable | Appearance and interaction are not guaranteed                                     | Define explicit support targets and opaque readable fallbacks; client-only gestures cannot supply no-JS behavior      |

Ordinary backdrop blur is broadly available in modern browsers ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/backdrop-filter)); that does not make SVG backdrop displacement interoperable. Relevant engine reports remain [WebKit 245510](https://bugs.webkit.org/show_bug.cgi?id=245510) and [Firefox 1961378](https://bugzilla.mozilla.org/show_bug.cgi?id=1961378). Glisse's own source chooses its fallback regardless of future improvements in an engine, so user-agent routing should be re-evaluated when upgrading.

Glisse's CSS build targets Safari 16, Chrome 111, and Firefox 113, but build targets are not a published real-device support guarantee. The stylesheet also uses modern selectors and color functions. Aura already uses Tailwind 4; its documented core browser floor is Chrome 111, Safari 16.4, and Firefox 128 ([official compatibility page](https://tailwindcss.com/docs/compatibility)). Supporting substantially older embedded browsers requires broader redesign work than adding a glass fallback.

## Accessibility and integration findings

### Critical: default filled-button text contrast

The default 14px white label on light-mode blue `#0088ff` measures **3.52:1**. Dark-mode blue `#0091ff` measures **3.23:1**. Filled destructive red defaults similarly measure 3.57:1 and 3.43:1. These do not meet the normal-text 4.5:1 threshold. The values are computed from opaque CSS colors, rather than estimated from screenshots. Override the palette and recheck hover/active states before using these defaults. See [Glisse button colors](https://github.com/0kzh/glisse/blob/61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb/src/styles.css#L194) and [WCAG contrast minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).

### High: accessibility preferences and adaptable sizing

Glisse supports light/dark themes, focus-visible outlines, semantic controls, menu keyboard navigation, and reduced-motion spring behavior. Its stylesheet has no explicit reduced-transparency, increased-contrast, or forced-colors treatment. Reduced motion does not shut down the background-copy loop. Aura already contains explicit reduced-transparency/contrast styles and a pointer-glow quiet mode; preserve and extend these behaviors.

Use opaque surfaces with strong borders for contrast/transparency preferences, and make the effect tier explicitly selectable because [reduced-transparency media-query support is limited](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-transparency). A CSS override alone does not stop Glisse's refraction hook from doing work.

Defaults include 40px buttons, 32px tab bodies, 84px tab slots, 40px input height, 14px input text, and a fixed 200px menu. These need testing and adaptation for touch targets, zoom, longer Russian labels, virtual keyboards, and narrow windows. Smaller-than-44px controls are a mobile usability concern, not an automatic claim that every component violates WCAG target sizing; the switch, for example, adds an expanded hit region.

### High: preserve behavior underneath the new appearance

- Aura's existing dropdown content uses a Radix portal, viewport-aware available height, scrolling, and collision padding. Glisse's menu is an absolutely positioned 200px sibling with start/end alignment, without a portal or viewport-collision system. Preserve Aura's menu foundations and restyle them, particularly for tables, dialogs, and screen edges.
- Glisse TabBar's custom Link receives `href`; Aura uses TanStack routing with `to` and search state. Use an adapter and verify back/forward, deep links, and selection derived from location. Its segmented-control mode also needs application-level panel relationships and labeling.
- SearchField defaults to English Search and Input hard-codes its clear-button label to Clear. The latter has no dedicated translation prop. An Aura-owned implementation or upstream change is needed for complete Russian localization.
- Switch is a button with `role="switch"`, not a checkbox input or hidden form field. Controlled state works, but native form serialization and required-field behavior need deliberate integration.
- There is no component prop that disables the refraction hook. Setting the CSS refraction strength to zero does not prevent lens generation or background-copy maintenance. A true low-effects tier should render a separate simple primitive or use a maintained fork with an explicit disabled path.

References: [Aura dropdown](../src/components/ui/dropdown-menu.tsx#L48), [Glisse menu](https://github.com/0kzh/glisse/blob/61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb/src/menu.tsx#L288), [TabBar](https://github.com/0kzh/glisse/blob/61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb/src/tab-bar.tsx#L350), [Input](https://github.com/0kzh/glisse/blob/61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb/src/input.tsx), [Switch](https://github.com/0kzh/glisse/blob/61c1f6c63b3c3b165fb4cc7c1ae4ba87be47b1eb/src/switch.tsx).

## Proposed redesign structure

1. **Content:** opaque semantic surfaces for learning and administration. This preserves readable data and bounds filtering work independently of record count.
2. **Functional layer:** lightly translucent navigation, toolbar, and a few floating controls. Scope the material to its purpose; Apple's Materials guidance says, “Use Liquid Glass effects sparingly.” The local design reference is `materials.md > Liquid Glass`; see [Apple Materials](https://developer.apple.com/design/human-interface-guidelines/materials).
3. **Effect tiers:** opaque; CSS blur/tint; optional SVG refraction. Keep functions and layout identical. Initially restrict expensive refraction to a small measured experiment. Avoid cloning real application data to force visual parity across browsers.
4. **Aura-owned component API:** keep existing routing, Radix focus/overlay behavior, localization, validation, loading states, and PWA startup behind the new skin. Take Glisse's restrained press/spring ideas where they help frequent tasks.
5. **Bound ongoing work:** no continuous decorative synchronization while idle; no offscreen effect loops; bounded lens caching if refraction is adopted; suspend or omit effects for low-effects preferences. Any fork must preserve upstream MIT attribution and pin the reviewed version.

The design thesis should be a calm learning workspace with tactile navigation. The glass is most useful where it reinforces that separation. An all-glass record grid would weaken reading hierarchy while increasing rendering work.

## Evidence required before committing to the rendering approach

Build one representative screen with the same data and controls in three variants: current UI, proposed CSS-only glass, and selective Glisse refraction. Use production builds and repeat the same interactions with effects on/off. This is a proposed experiment; none of these variants was integrated in this review.

Measure startup separately from motion: transferred/compressed bytes, FCP/LCP, CLS, and interaction latency for startup; frame-time distributions, long tasks, layout/paint, idle CPU, DOM count, and memory for motion. Exercise scrolling a populated table, opening a menu near an edge, widget navigation during data loading, input while the keyboard is open, resize/orientation changes, background/resume, and repeated navigation/resize for cache growth. Include English/Russian, zoom/larger text, dark/light, reduced motion, high contrast, and an explicit low-effects setting.

At minimum use a physical iPhone in Safari and standalone mode, a physical midrange Android in Chrome, desktop Chrome/Edge, Firefox, Safari, and representative embedded browsers. At 60Hz the total frame budget is about 16.7ms; at 120Hz about 8.3ms. CPU throttling is useful but does not reproduce a phone's GPU or battery constraints. Decide adoption from those measurements, rather than a demo's appearance or an unrelated Lighthouse score.
