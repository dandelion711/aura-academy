# Clickable widget animation investigation

Investigated 2026-10-03. Production animation code was unchanged at the time of investigation.

Resolved 2026-10-14: removed student tile transform/opacity transitions and hover lift, retaining border/background/shadow feedback. Staff metric hover lift was also removed. The expanded motion harness now covers a clickable tile and confirms its computed transform tracks GSAP directly. See `docs/portal-design-motion.md` for all audit changes and verification.

## Finding

Clickable student tiles render a different entrance because CSS and GSAP both animate `transform` on the same element. The click handler itself does not affect GSAP.

- `StudentPortal.tsx:113–120`: adding `onClick` changes a tile from a `div` to a `button` and adds `portal-card-hover`. Both branches have `data-motion-enter`.
- `styles.css:194–202` and `312–316`: that class adds a 180ms `transform` transition and a hover `translateY(-2px)`.
- `use-page-entrance.ts:38–50`: GSAP writes `y: 10 → 0` and `opacity: 0.8 → 1` over 320ms, then clears its inline transform and opacity. Clickability is never inspected. Multiple targets also receive up to 90ms of stagger according to DOM order.

Every GSAP transform update becomes another target for the CSS transition. The displayed position chases GSAP's requested position instead of following its easing. This occurs even without hover. If the pointer is over the tile, clearing the inline transform also reveals the CSS hover transform, adding a second movement at completion.

## Browser evidence

Used headless installed Google Chrome against local Vite, with the real production `usePageEntrance` hook and stylesheet. Synthetic tiles reproduced the production element types and classes; each had its own scope and one entrance target to eliminate stagger as a variable. No account or backend access was required.

One normal-motion, unhovered replay produced:

| Time after replay | Static tile position | Clickable tile position | GSAP requested position |
| --- | --- | --- | --- |
| 249ms | 0.092px | 1.068px | 0.092px |
| 333ms | 0px | 0.698px | Inline transform already cleared |

The static tile and clickable staff metric tracked GSAP's requested position. The student tile continued settling after the 320ms tween completed. Opacity matched across these fixtures.

Removing only the student tile's CSS transform transition made its unhovered entrance match the static tile at every sampled frame. Hover still jumped to -2px when GSAP cleared the inline transform, so removing the transition alone does not resolve both behaviors.

## Related behavior

Staff metrics already override their broad Tailwind `transition` with transitions limited to border and shadow (`styles.css:497–500`), so they do not have the same entrance lag. However, their Tailwind hover `translate` lives on the GSAP target too. Browser measurement confirmed that it is suppressed during the entrance and returns on completion.

Moving student hover from `transform` to the independent CSS `translate` property on the same target equalized the GSAP transform path but also suppressed the hover lift during the entrance. The installed GSAP CSSPlugin normalizes independent transforms and writes `style.translate = "none"` in `node_modules/gsap/src/CSSPlugin.js:614–618`. This is therefore not a complete solution.

Certificate records transition only border and shadow (`styles.css:600–604`); source inspection found no equivalent transform transition conflict there.

## Recommended fix

Give entrance and hover separate DOM elements: animate an outer wrapper with `data-motion-enter`, and retain the button's hover styles on the inner button. Preserve the grid item's sizing and layout classes on the wrapper and make the inner button fill it. Keep the click handler, button semantics, and focus treatment on the button. The same separation can prevent staff hover translation from being suppressed.

The browser fixture verified that the wrapper followed the static entrance at every sampled frame while the inner button retained its -2px hover lift throughout. Reduced motion removed both spatial movements and retained the fade.

A simpler alternative is to keep only border, background, and shadow hover feedback, removing the transform transition and hover lift from the GSAP target.

## Verification scope

Measured normal/reduced motion, unhovered/hovered replay, a removed-transition override, a CSS-translate override, and the wrapper alternative. A second matrix separately hovered student, staff, and wrapper fixtures. Thirteen assertions passed for divergence, post-tween settling, matching control positions, the removed-transition comparison, wrapper hover preservation, staff hover suppression, and reduced-motion behavior.

Temporary fixture files and browser overrides were removed. Measurements and local driver scripts remain under `/tmp/aura-widget-motion-*`. This was an isolated hook/CSS reproduction, not an end-to-end account workflow or a cross-browser test. The existing `scripts/motion-check.tsx` only contains a nonclickable card and therefore does not cover this conflict; add clickable and hovered cases when implementing the fix.

GSAP's documented [`clearProps` behavior](https://gsap.com/docs/v3/GSAP/CorePlugins/CSS/#clearprops) explains why stylesheet transforms regain control after inline styles are cleared.
