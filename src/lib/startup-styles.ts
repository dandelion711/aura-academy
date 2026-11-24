import { widgetUnlockStyles } from "./widget-unlock-styles";
import {
  STARTUP_FADE_MS,
  STARTUP_FINISH_MS,
  STARTUP_JUMP_DELAY_MS,
  STARTUP_JUMP_MS,
  STARTUP_QUICK_EXIT_MS,
  STARTUP_REVEAL_MS,
} from "./startup-motion";

// Sent in the server-rendered head so startup does not depend on the app stylesheet.
export const startupStyles = `
  @property --startup-dissipate {
    syntax: "<percentage>";
    inherits: false;
    initial-value: 0%;
  }
  html { background: #faf8f4; }
  body { margin: 0; }
  @media (display-mode: standalone) { html, body { background: #f3f6fa; } }
  .aura-startup {
    min-height: 100vh;
    min-height: 100dvh;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
    padding: 24px;
    background: radial-gradient(ellipse at 50% 45%, #fcfdff, #f3f6fa 60%);
    color: #173c5a;
    font: 14px/1.5 system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
    text-align: center;
  }
  .aura-startup-loading { position: relative; z-index: 2; display: flex; flex-direction: column; align-items: center; }
  .aura-startup-overlay { position: fixed; inset: 0; z-index: 100; isolation: isolate; overflow: hidden; background: transparent; }
  .aura-startup-backdrop {
    position: absolute;
    inset: 0;
    z-index: 0;
    background: radial-gradient(ellipse at 50% 45%, #fcfdff, #f3f6fa 60%);
    pointer-events: none;
  }
  .aura-startup-iris-depth, .aura-startup-iris-rim {
    position: absolute;
    z-index: 1;
    left: var(--startup-iris-x, 50%);
    top: var(--startup-iris-y, 50%);
    width: var(--startup-iris-size, 150vmax);
    height: var(--startup-iris-size, 150vmax);
    box-sizing: border-box;
    border-radius: 50%;
    opacity: 0;
    transform: translate(-50%, -50%) scale(var(--startup-iris-scale, .001));
    pointer-events: none;
  }
  .aura-startup-iris-depth {
    box-shadow:
      inset 0 18px 30px rgba(24, 53, 80, .25),
      inset 0 -10px 20px rgba(255, 255, 255, .68),
      0 14px 32px rgba(26, 59, 85, .2);
  }
  .aura-startup-iris-rim {
    border: 2px solid rgba(255, 255, 255, .95);
    box-shadow:
      0 -2px 8px rgba(255, 255, 255, .92),
      0 0 24px rgba(112, 193, 227, .35),
      inset 0 0 20px rgba(255, 255, 255, .65),
      inset 0 0 3px rgba(77, 169, 211, .5);
  }
  .aura-startup-iris-echo {
    border: 1px solid rgba(148, 210, 222, .5);
    box-shadow: 0 0 18px rgba(129, 196, 184, .16);
  }
  .aura-startup-welcome {
    margin-bottom: 16px;
    color: #0f172a;
    font-family: var(--font-serif, "Fraunces", Georgia, serif);
    font-size: 1.875rem;
    line-height: 2.25rem;
    font-weight: 300;
    font-optical-sizing: auto;
    letter-spacing: -.025em;
    white-space: pre;
    opacity: 1;
  }
  @media (min-width: 640px) {
    .aura-startup-welcome { font-size: 2.25rem; line-height: 2.5rem; }
  }
  .aura-startup-welcome-letter { position: relative; display: inline-block; }
  .aura-startup-welcome-ink {
    display: inline-block;
    animation: aura-startup-welcome-in 500ms var(--ease-out, cubic-bezier(.23,1,.32,1)) var(--welcome-delay) both;
  }
  .aura-startup-welcome-fog {
    position: absolute;
    inset: 0;
    color: transparent;
    text-shadow: 0 0 6px #47657b, 0 -4px 10px rgba(122, 191, 174, .6);
    pointer-events: none;
    animation: aura-startup-welcome-condense 600ms var(--ease-out, cubic-bezier(.23,1,.32,1)) var(--welcome-delay) both;
  }
  .aura-startup-logo { display: block; width: 140px; height: auto; margin-bottom: 42px; }
  .aura-startup-spinner { position: relative; isolation: isolate; width: 128px; height: 128px; margin-bottom: 32px; }
  .aura-startup p { margin: 0; font: inherit; color: #47657b; }
  .aura-startup-leap { position: relative; z-index: 1; transform-origin: 50% 85%; transform-style: preserve-3d; }
  .aura-startup-mascot { position: relative; z-index: 1; transform-style: preserve-3d; }
  .aura-startup-mascot::before {
    content: "";
    position: absolute;
    inset: 2px;
    border-radius: 24%;
    background: linear-gradient(145deg, #e8f4fc, #abc8da);
    box-shadow: 0 8px 18px rgba(30, 72, 102, .14);
    transform: translateZ(-8px);
  }
  .aura-startup-shadow {
    position: absolute;
    z-index: 0;
    left: 12%;
    bottom: -22px;
    width: 76%;
    height: 24px;
    border-radius: 50%;
    background: radial-gradient(ellipse, rgba(27, 65, 92, .3), rgba(47, 94, 126, .1) 42%, transparent 72%);
    opacity: 0;
    pointer-events: none;
  }
  .aura-startup-vanish-flash {
    position: absolute;
    z-index: 3;
    inset: -28px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(255, 255, 255, .98) 0%, rgba(204, 248, 255, .9) 8%, rgba(105, 195, 222, .38) 27%, transparent 62%);
    opacity: 0;
    transform: scale(.72);
    pointer-events: none;
  }
  .aura-startup-vanish-flash::before, .aura-startup-vanish-flash::after {
    content: "";
    position: absolute;
    top: 50%;
    left: 50%;
    border-radius: 999px;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, .95) 47%, #fff 50%, rgba(255, 255, 255, .95) 53%, transparent);
    box-shadow: 0 0 12px rgba(128, 223, 241, .75);
  }
  .aura-startup-vanish-flash::before {
    width: 72%;
    height: 3px;
    transform: translate(-50%, -50%) rotate(-18deg);
  }
  .aura-startup-vanish-flash::after {
    width: 58%;
    height: 2px;
    transform: translate(-50%, -50%) rotate(72deg);
  }
  .aura-startup-status { display: grid; }
  .aura-startup-status > p { grid-area: 1 / 1; }
  .aura-startup-ready-label { opacity: 0; }
  .aura-startup-ripple {
    position: absolute;
    inset: -8px;
    border: 1px solid rgba(77, 169, 211, .5);
    border-radius: 50%;
    background: radial-gradient(circle, transparent 48%, rgba(153, 221, 242, .2) 100%);
    box-shadow: 0 0 24px rgba(101, 192, 227, .15), inset 0 0 16px rgba(255, 255, 255, .8);
    opacity: 0;
    pointer-events: none;
  }
  .aura-startup-ripple-echo { inset: -4px; border-color: rgba(106, 187, 175, .3); }
  .aura-startup-sparks { position: absolute; inset: 0; z-index: 2; pointer-events: none; }
  .aura-startup-spark-orbit {
    position: absolute;
    inset: 0;
    transform: rotate(var(--spark-angle));
  }
  .aura-startup-spark {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 9px;
    height: 9px;
    margin: -4.5px;
    background: #6bbbd5;
    clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%);
    opacity: 0;
  }
  .aura-startup-spark-orbit:nth-child(even) .aura-startup-spark { background: #7abfae; }
  .aura-startup-overlay[data-state="ready"] {
    pointer-events: none;
    animation: aura-startup-dismiss ${STARTUP_FADE_MS}ms var(--ease-out, cubic-bezier(.23,1,.32,1)) ${STARTUP_FINISH_MS - STARTUP_FADE_MS}ms both;
  }
  .aura-startup-overlay[data-state="ready"] :is(.aura-startup-backdrop, .aura-startup-welcome, .aura-startup-logo, .aura-startup-status) {
    animation: aura-startup-dismiss ${STARTUP_REVEAL_MS}ms var(--ease-out, cubic-bezier(.23,1,.32,1)) both;
  }
  @supports (clip-path: path(evenodd, "M 0 0 H 1 V 1 H 0 Z")) {
    .aura-startup-overlay[data-state="ready"] :is(.aura-startup-backdrop, .aura-startup-welcome, .aura-startup-logo, .aura-startup-status) {
      animation: aura-startup-iris ${STARTUP_REVEAL_MS}ms var(--ease-in-out, cubic-bezier(.77,0,.175,1)) both;
    }
    .aura-startup-overlay[data-state="ready"] :is(.aura-startup-iris-depth, .aura-startup-iris-rim) {
      animation: aura-startup-iris-rim ${STARTUP_REVEAL_MS}ms var(--ease-in-out, cubic-bezier(.77,0,.175,1)) both;
    }
    .aura-startup-overlay[data-state="ready"] .aura-startup-iris-echo { animation-delay: 80ms; }
  }
  .aura-startup-overlay[data-state="ready"] .aura-startup-leap {
    animation: aura-startup-jump ${STARTUP_JUMP_MS}ms var(--ease-out, cubic-bezier(.23,1,.32,1)) ${STARTUP_JUMP_DELAY_MS}ms both;
  }
  .aura-startup-overlay[data-state="ready"] .aura-startup-mascot {
    animation: aura-startup-vanish ${STARTUP_JUMP_MS}ms var(--ease-out, cubic-bezier(.23,1,.32,1)) ${STARTUP_JUMP_DELAY_MS}ms both;
  }
  .aura-startup-overlay[data-state="ready"] .aura-startup-vanish-flash {
    animation: aura-startup-flash ${STARTUP_JUMP_MS}ms var(--ease-out, cubic-bezier(.23,1,.32,1)) ${STARTUP_JUMP_DELAY_MS}ms both;
  }
  .aura-startup-overlay[data-state="ready"] .aura-startup-shadow {
    animation: aura-startup-shadow ${STARTUP_FINISH_MS}ms var(--ease-out, cubic-bezier(.23,1,.32,1)) both;
  }
  .aura-startup-overlay[data-state="ready"] .aura-startup-ripple {
    animation: aura-startup-ripple 640ms var(--ease-out, cubic-bezier(.23,1,.32,1)) both;
  }
  .aura-startup-overlay[data-state="ready"] .aura-startup-ripple-echo { animation-delay: 80ms; }
  .aura-startup-overlay[data-state="ready"] .aura-startup-spark {
    animation: aura-startup-spark 400ms var(--ease-out, cubic-bezier(.23,1,.32,1)) ${STARTUP_JUMP_DELAY_MS + 240}ms both;
  }
  .aura-startup-overlay[data-state="ready"] .aura-startup-spark-orbit:nth-child(even) .aura-startup-spark { animation-delay: ${STARTUP_JUMP_DELAY_MS + 295}ms; }
  .aura-startup-overlay[data-state="ready"] :is(.unlock-shine-light, .widget-unlock-aura) { animation-play-state: paused; }
  .aura-startup-overlay[data-state="ready"] :is(.unlock-shine-border, .unlock-shine-projection) {
    opacity: 0;
    transition: opacity 180ms var(--ease-out, cubic-bezier(.23,1,.32,1));
  }
  .aura-startup-overlay[data-state="ready"] .widget-unlock-light-sweep {
    animation: aura-startup-glint ${STARTUP_JUMP_MS}ms var(--ease-out, cubic-bezier(.23,1,.32,1)) ${STARTUP_JUMP_DELAY_MS}ms both;
  }
  @keyframes aura-startup-welcome-in {
    from { opacity: 0; transform: translateY(-65%); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes aura-startup-welcome-condense {
    0% { opacity: 0; transform: translateY(-100%) scale(1.15); }
    25% { opacity: .65; }
    100% { opacity: 0; transform: translateY(0) scale(1); }
  }
  @keyframes aura-startup-welcome-fade { from { opacity: 0; } to { opacity: 1; } }
  @keyframes aura-startup-dismiss { from { opacity: 1; } to { opacity: 0; } }
  @keyframes aura-startup-iris {
    from { clip-path: var(--startup-iris-closed); }
    to { clip-path: var(--startup-iris-open); }
  }
  @keyframes aura-startup-iris-rim {
    0% { opacity: 0; transform: translate(-50%, -50%) scale(var(--startup-iris-scale)); }
    12% { opacity: .9; }
    76% { opacity: .65; }
    100% { opacity: 0; transform: translate(-50%, -50%) scale(1); }
  }
  @keyframes aura-startup-jump {
    0% { transform: perspective(700px) translate3d(0, 0, 0) rotateX(0deg) rotateY(0deg) rotateZ(0deg) scale3d(1, 1, 1); }
    22% { transform: perspective(700px) translate3d(0, 8%, -12px) rotateX(8deg) rotateY(-5deg) rotateZ(-3deg) scale3d(1.07, .88, 1); }
    68% { transform: perspective(700px) translate3d(4%, -82%, 70px) rotateX(-6deg) rotateY(8deg) rotateZ(4deg) scale3d(1.01, 1.04, 1); }
    100% { transform: perspective(700px) translate3d(4%, -96%, 58px) rotateX(-4deg) rotateY(4deg) rotateZ(2deg) scale3d(1, 1, 1); }
  }
  @keyframes aura-startup-vanish {
    0%, 69% { opacity: 1; clip-path: circle(72% at 50% 50%); transform: scale(1); }
    78% { opacity: 1; clip-path: circle(35% at 50% 50%); transform: scale(1.04); }
    85% { opacity: 1; clip-path: circle(10% at 50% 50%); transform: scale(.98); }
    92%, 100% { opacity: 0; clip-path: circle(0% at 50% 50%); transform: scale(.92); }
  }
  @keyframes aura-startup-flash {
    0%, 72% { opacity: 0; transform: scale(.72); }
    80% { opacity: .95; transform: scale(1); }
    91% { opacity: .48; transform: scale(1.2); }
    100% { opacity: 0; transform: scale(1.45); }
  }
  @keyframes aura-startup-shadow {
    0% { opacity: 0; transform: scale(1); }
    18%, 52% { opacity: .65; transform: scale(1); }
    64% { opacity: .4; transform: scale(1.08, .85); }
    80% { opacity: .16; transform: translateX(6%) scale(.65); }
    100% { opacity: 0; transform: translateX(10%) scale(.4); }
  }
  @keyframes aura-startup-glint {
    0%, 22% { opacity: 0; transform: translateX(-80%); }
    48% { opacity: .6; }
    78%, 100% { opacity: 0; transform: translateX(80%); }
  }
  @keyframes aura-startup-ripple {
    0% { opacity: 0; transform: scale(.96); }
    18% { opacity: .85; }
    100% { opacity: 0; transform: scale(2.1); }
  }
  @keyframes aura-startup-spark {
    0% { opacity: 0; transform: translateY(-62px) rotate(0deg) scale(.9); }
    22% { opacity: .9; }
    100% { opacity: 0; transform: translateY(-112px) rotate(65deg) scale(.65); }
  }
  @keyframes aura-startup-quick-dismiss {
    0%, 96% { opacity: 1; }
    100% { opacity: 0; }
  }
  @keyframes aura-startup-quick-drift-up {
    from { opacity: 1; transform: translate3d(0, 0, 0) scale(1); filter: blur(0px); }
    to { opacity: 0; transform: translate3d(0, -18px, 0) scale(1.07); filter: blur(9px); }
  }
  @keyframes aura-startup-quick-logo {
    from { opacity: 1; transform: translate3d(0, 0, 0) scale(1); filter: blur(0px); }
    to { opacity: 0; transform: translate3d(0, -10px, 0) scale(1.08); filter: blur(10px); }
  }
  @keyframes aura-startup-quick-mascot {
    from { opacity: 1; transform: translate3d(0, 0, 0) scale(1); filter: blur(0px); }
    to { opacity: 0; transform: translate3d(0, -4px, 0) scale(1.12); filter: blur(11px); }
  }
  @keyframes aura-startup-quick-drift-down {
    from { opacity: 1; transform: translate3d(0, 0, 0) scale(1); filter: blur(0px); }
    to { opacity: 0; transform: translate3d(0, 12px, 0) scale(1.05); filter: blur(8px); }
  }
  @keyframes aura-startup-quick-mist {
    0% { opacity: 0; transform: scale(.94); }
    24% { opacity: .52; }
    100% { opacity: 0; transform: scale(1.85); }
  }
  @keyframes aura-startup-quick-backdrop {
    0% { --startup-dissipate: 0%; opacity: 1; transform: scale(1); }
    45% { opacity: .82; }
    100% { --startup-dissipate: 175%; opacity: 0; transform: scale(1.04); }
  }
  ${widgetUnlockStyles}
  .aura-startup-overlay[data-state="ready"][data-exit="quick"] {
    animation: aura-startup-quick-dismiss ${STARTUP_QUICK_EXIT_MS}ms linear 0ms both;
  }
  .aura-startup-overlay[data-state="ready"][data-exit="quick"] .aura-startup-welcome {
    animation: aura-startup-quick-drift-up 250ms cubic-bezier(.33, 1, .68, 1) 0ms both;
  }
  .aura-startup-overlay[data-state="ready"][data-exit="quick"] .aura-startup-logo {
    animation: aura-startup-quick-logo 260ms cubic-bezier(.33, 1, .68, 1) 25ms both;
  }
  .aura-startup-overlay[data-state="ready"][data-exit="quick"] .aura-startup-leap {
    transform-style: flat;
    animation: aura-startup-quick-mascot 290ms cubic-bezier(.33, 1, .68, 1) 35ms both;
  }
  .aura-startup-overlay[data-state="ready"][data-exit="quick"] .aura-startup-ripple {
    border-color: transparent;
    background: radial-gradient(circle, rgba(173, 224, 240, .28) 0%, rgba(122, 191, 174, .18) 46%, transparent 74%);
    box-shadow: none;
    filter: blur(8px);
    animation: aura-startup-quick-mist 300ms cubic-bezier(.33, 1, .68, 1) 0ms both;
  }
  .aura-startup-overlay[data-state="ready"][data-exit="quick"] .aura-startup-status {
    animation: aura-startup-quick-drift-down 230ms cubic-bezier(.33, 1, .68, 1) 15ms both;
  }
  .aura-startup-overlay[data-state="ready"][data-exit="quick"] .aura-startup-backdrop {
    --startup-dissipate: 0%;
    -webkit-mask-image:
      radial-gradient(ellipse 76% 64% at 50% 48%, transparent calc(var(--startup-dissipate) - 58%), rgba(0, 0, 0, .38) calc(var(--startup-dissipate) - 26%), #000 var(--startup-dissipate)),
      radial-gradient(ellipse 68% 58% at 39% 38%, transparent calc(var(--startup-dissipate) - 68%), rgba(0, 0, 0, .44) calc(var(--startup-dissipate) - 36%), #000 calc(var(--startup-dissipate) - 8%)),
      radial-gradient(ellipse 70% 60% at 62% 58%, transparent calc(var(--startup-dissipate) - 74%), rgba(0, 0, 0, .44) calc(var(--startup-dissipate) - 42%), #000 calc(var(--startup-dissipate) - 14%));
    mask-image:
      radial-gradient(ellipse 76% 64% at 50% 48%, transparent calc(var(--startup-dissipate) - 58%), rgba(0, 0, 0, .38) calc(var(--startup-dissipate) - 26%), #000 var(--startup-dissipate)),
      radial-gradient(ellipse 68% 58% at 39% 38%, transparent calc(var(--startup-dissipate) - 68%), rgba(0, 0, 0, .44) calc(var(--startup-dissipate) - 36%), #000 calc(var(--startup-dissipate) - 8%)),
      radial-gradient(ellipse 70% 60% at 62% 58%, transparent calc(var(--startup-dissipate) - 74%), rgba(0, 0, 0, .44) calc(var(--startup-dissipate) - 42%), #000 calc(var(--startup-dissipate) - 14%));
    -webkit-mask-composite: source-in;
    mask-composite: intersect;
    animation: aura-startup-quick-backdrop 380ms cubic-bezier(.33, 1, .68, 1) 40ms both;
  }
  .aura-startup-overlay[data-state="ready"][data-exit="quick"] :is(.aura-startup-loading, .aura-startup-iris-depth, .aura-startup-iris-rim, .aura-startup-ripple-echo, .aura-startup-mascot, .aura-startup-vanish-flash, .aura-startup-shadow, .aura-startup-spark, .widget-unlock-light-sweep) { animation: none; }
  .aura-startup-overlay[data-state="ready"][data-exit="fade"] { animation-duration: ${STARTUP_FADE_MS}ms; animation-delay: 0ms; }
  .aura-startup-overlay[data-state="ready"][data-exit="fade"] :is(.aura-startup-backdrop, .aura-startup-loading, .aura-startup-iris-depth, .aura-startup-iris-rim, .aura-startup-welcome, .aura-startup-logo, .aura-startup-leap, .aura-startup-mascot, .aura-startup-vanish-flash, .aura-startup-shadow, .aura-startup-ripple, .aura-startup-spark, .aura-startup-status, .widget-unlock-light-sweep) { animation: none; }
  @media (prefers-reduced-motion: reduce) {
    .aura-startup-welcome-ink { animation: aura-startup-welcome-fade 200ms var(--ease-out, cubic-bezier(.23,1,.32,1)) both; }
    .aura-startup-welcome-fog { display: none; }
    .aura-startup-overlay[data-state="ready"],
    .aura-startup-overlay[data-state="ready"][data-exit="quick"] { animation: aura-startup-dismiss ${STARTUP_FADE_MS}ms var(--ease-out, cubic-bezier(.23,1,.32,1)) 0ms both; }
    .aura-startup-overlay[data-state="ready"] :is(.aura-startup-backdrop, .aura-startup-loading, .aura-startup-iris-depth, .aura-startup-iris-rim, .aura-startup-welcome, .aura-startup-logo, .aura-startup-leap, .aura-startup-mascot, .aura-startup-vanish-flash, .aura-startup-shadow, .aura-startup-ripple, .aura-startup-spark, .aura-startup-status, .widget-unlock-light-sweep),
    .aura-startup-overlay[data-state="ready"][data-exit="quick"] :is(.aura-startup-backdrop, .aura-startup-loading, .aura-startup-iris-depth, .aura-startup-iris-rim, .aura-startup-welcome, .aura-startup-logo, .aura-startup-leap, .aura-startup-mascot, .aura-startup-vanish-flash, .aura-startup-shadow, .aura-startup-ripple, .aura-startup-spark, .aura-startup-status, .widget-unlock-light-sweep) {
      animation: none;
      -webkit-mask-image: none;
      mask-image: none;
      filter: none;
    }
    .aura-startup-mascot::before { display: none; }
  }
  @media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
    .aura-startup-welcome-fog { display: none; }
    .aura-startup-iris-depth, .aura-startup-iris-rim, .aura-startup-shadow, .aura-startup-vanish-flash, .aura-startup-ripple, .aura-startup-sparks, .aura-startup-mascot::before { display: none; }
    .aura-startup-overlay[data-state="ready"][data-exit="quick"] .aura-startup-backdrop { -webkit-mask-image: none; mask-image: none; }
    .aura-startup-overlay[data-state="ready"][data-exit="quick"] :is(.aura-startup-welcome, .aura-startup-logo, .aura-startup-leap, .aura-startup-status) { animation-name: aura-startup-dismiss; }
  }
`;
