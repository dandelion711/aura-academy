import { widgetUnlockStyles } from "./widget-unlock-styles";
import { STARTUP_FADE_MS, STARTUP_FINISH_MS } from "./startup-motion";

// Sent in the server-rendered head so startup does not depend on the app stylesheet.
export const startupStyles = `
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
  .aura-startup-loading { display: flex; flex-direction: column; align-items: center; }
  .aura-startup-overlay { position: fixed; inset: 0; z-index: 100; overflow: hidden; }
  .aura-startup-logo { display: block; width: 140px; height: auto; margin-bottom: 42px; }
  .aura-startup-spinner { position: relative; isolation: isolate; width: 128px; height: 128px; margin-bottom: 32px; }
  .aura-startup p { margin: 0; font: inherit; color: #47657b; }
  .aura-startup-mascot { position: relative; z-index: 1; }
  .aura-startup-status { display: grid; }
  .aura-startup-status > p { grid-area: 1 / 1; }
  .aura-startup-ready-label { opacity: 0; }
  .aura-startup-ripple {
    position: absolute;
    inset: -8px;
    border: 1px solid rgba(77, 169, 211, .5);
    border-radius: 32%;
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
  .aura-startup-success {
    position: absolute;
    z-index: 3;
    right: -10px;
    bottom: -8px;
    display: grid;
    place-items: center;
    box-sizing: border-box;
    width: 38px;
    height: 38px;
    border: 3px solid #f8fbfd;
    border-radius: 50%;
    background: #277b70;
    box-shadow: 0 4px 14px rgba(39, 123, 112, .2);
    color: #fff;
    opacity: 0;
    pointer-events: none;
  }
  .aura-startup-overlay[data-state="ready"] {
    animation: aura-startup-dismiss ${STARTUP_FADE_MS}ms var(--ease-out, cubic-bezier(.23,1,.32,1)) ${STARTUP_FINISH_MS - STARTUP_FADE_MS}ms both;
  }
  .aura-startup-overlay[data-state="ready"] .aura-startup-mascot {
    animation: aura-startup-settle 360ms var(--ease-out, cubic-bezier(.23,1,.32,1)) both;
  }
  .aura-startup-overlay[data-state="ready"] .aura-startup-ripple {
    animation: aura-startup-ripple 480ms var(--ease-out, cubic-bezier(.23,1,.32,1)) both;
  }
  .aura-startup-overlay[data-state="ready"] .aura-startup-ripple-echo { animation-delay: 60ms; }
  .aura-startup-overlay[data-state="ready"] .aura-startup-spark {
    animation: aura-startup-spark 400ms var(--ease-out, cubic-bezier(.23,1,.32,1)) 40ms both;
  }
  .aura-startup-overlay[data-state="ready"] .aura-startup-spark-orbit:nth-child(even) .aura-startup-spark { animation-delay: 80ms; }
  .aura-startup-overlay[data-state="ready"] .aura-startup-success {
    animation: aura-startup-badge 240ms var(--ease-out, cubic-bezier(.23,1,.32,1)) 60ms both;
  }
  .aura-startup-overlay[data-state="ready"] .aura-startup-pending-label {
    animation: aura-startup-label-out 140ms var(--ease-out, cubic-bezier(.23,1,.32,1)) both;
  }
  .aura-startup-overlay[data-state="ready"] .aura-startup-ready-label {
    animation: aura-startup-label-in 200ms var(--ease-out, cubic-bezier(.23,1,.32,1)) 80ms both;
  }
  .aura-startup-overlay[data-state="ready"] :is(.unlock-shine-light, .widget-unlock-aura, .widget-unlock-light-sweep) { animation-play-state: paused; }
  .aura-startup-overlay[data-state="ready"] :is(.unlock-shine-border, .unlock-shine-projection, .widget-unlock-light-sweep) {
    opacity: 0;
    transition: opacity 180ms var(--ease-out, cubic-bezier(.23,1,.32,1));
  }
  @keyframes aura-startup-dismiss { from { opacity: 1; } to { opacity: 0; } }
  @keyframes aura-startup-settle {
    0% { transform: translateY(0) scale(1); }
    40% { transform: translateY(-6px) scale(1.045); }
    100% { transform: translateY(0) scale(1); }
  }
  @keyframes aura-startup-ripple {
    0% { opacity: 0; transform: scale(.96); }
    18% { opacity: .85; }
    100% { opacity: 0; transform: scale(1.65); }
  }
  @keyframes aura-startup-spark {
    0% { opacity: 0; transform: translateY(-62px) rotate(0deg) scale(.9); }
    22% { opacity: .9; }
    100% { opacity: 0; transform: translateY(-112px) rotate(65deg) scale(.65); }
  }
  @keyframes aura-startup-badge {
    from { opacity: 0; transform: translateY(6px) scale(.9); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  @keyframes aura-startup-label-out {
    from { opacity: 1; transform: translateY(0); }
    to { opacity: 0; transform: translateY(-4px); }
  }
  @keyframes aura-startup-label-in {
    from { opacity: 0; transform: translateY(4px); }
    to { opacity: 1; transform: translateY(0); }
  }
  ${widgetUnlockStyles}
  @media (prefers-reduced-motion: reduce) {
    .aura-startup-overlay[data-state="ready"] { animation-duration: ${STARTUP_FADE_MS}ms; animation-delay: 0ms; }
    .aura-startup-overlay[data-state="ready"] :is(.aura-startup-mascot, .aura-startup-ripple, .aura-startup-spark, .aura-startup-success, .aura-startup-pending-label, .aura-startup-ready-label) { animation: none; }
    .aura-startup-overlay[data-state="ready"] .aura-startup-pending-label { opacity: 0; }
    .aura-startup-overlay[data-state="ready"] :is(.aura-startup-ready-label, .aura-startup-success) { opacity: 1; }
  }
  @media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
    .aura-startup-ripple, .aura-startup-sparks { display: none; }
    .aura-startup-success { box-shadow: none; }
  }
`;
