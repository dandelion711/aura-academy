// Shared critical CSS: the full-screen loader and widgets use the same motion language.
export const widgetUnlockStyles = `
  .widget-unlock-mark {
    --unlock-surface: linear-gradient(145deg, rgba(255,255,255,.98), rgba(227,241,252,.88));
    --unlock-edge: rgba(255,255,255,.95);
    --unlock-glow: rgba(79,163,224,.18);
    --unlock-light: rgba(255,255,255,.85);
    position: relative;
    display: block;
    width: 88px;
    height: 88px;
    color: inherit;
  }
  .widget-unlock-mark[data-variant="startup"] { width: 128px; height: 128px; }
  .widget-unlock-lens {
    position: relative;
    isolation: isolate;
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    box-sizing: border-box;
    overflow: hidden;
    border: 1px solid var(--unlock-edge);
    border-radius: 24%;
    background: var(--unlock-surface);
    box-shadow: inset 0 1px 1px rgba(255,255,255,.7), 0 8px 24px rgba(49,94,125,.08), 0 2px 5px rgba(49,94,125,.04);
    transform: translateZ(0);
    transition: transform 240ms var(--ease-out, cubic-bezier(.23,1,.32,1));
  }
  .widget-unlock-artwork { position: relative; z-index: 0; display: block; width: 100%; height: 100%; }
  .widget-unlock-artwork > img { display: block; width: 100%; height: 100%; object-fit: contain; }
  .widget-unlock-badge {
    position: absolute;
    right: -5px;
    bottom: -5px;
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    box-sizing: border-box;
    border: 2px solid #fff;
    border-radius: 50%;
    background: #e8f6ef;
    color: #29835e;
    box-shadow: 0 3px 8px rgba(30,80,60,.12);
    opacity: 0;
    transform: scale(.9);
    transition: opacity 120ms var(--ease-out, cubic-bezier(.23,1,.32,1)), transform 180ms var(--ease-out, cubic-bezier(.23,1,.32,1));
  }
  .widget-unlock-badge > svg { width: 18px; height: 18px; }
  .widget-unlock-mark[data-variant="startup"] .widget-unlock-badge { width: 32px; height: 32px; right: -6px; bottom: -6px; }
  .widget-unlock-mark[data-complete="true"] .widget-unlock-badge { opacity: 1; transform: scale(1); }

  .widget-unlock-aura {
    position: absolute;
    inset: -18px;
    border-radius: 50%;
    background: radial-gradient(circle, var(--unlock-glow), transparent 70%);
    animation: unlock-aura 2400ms ease-in-out infinite;
    pointer-events: none;
  }
  .unlock-shine-border, .unlock-shine-emitter {
    position: absolute;
    inset: 0;
    overflow: hidden;
    padding: 1px;
    border-radius: inherit;
    mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    -webkit-mask-composite: xor;
    mask-composite: exclude;
    pointer-events: none;
  }
  .unlock-shine-border { z-index: 3; }
  /* Blur the already-masked 1px emitter, so its light fades naturally onto the image. */
  .unlock-shine-projection {
    position: absolute;
    z-index: 2;
    inset: 0;
    border-radius: inherit;
    filter: blur(4px);
    opacity: .85;
    pointer-events: none;
  }
  .unlock-shine-light {
    position: absolute;
    inset: -60%;
    background: conic-gradient(from 0deg, transparent 0deg 190deg, rgba(98,181,239,.7) 245deg, var(--unlock-light) 285deg, transparent 325deg);
    animation: unlock-shine 3200ms linear infinite;
  }
  .unlock-shine-emitter > .unlock-shine-light {
    background: conic-gradient(from 0deg,
      transparent 0deg 190deg,
      rgba(68,153,248,.95) 245deg,
      rgba(107,203,255,.85) 285deg,
      transparent 325deg);
  }
  .widget-unlock-light-sweep {
    position: absolute;
    z-index: 1;
    inset: -20%;
    background: linear-gradient(110deg, transparent 34%, var(--unlock-light) 49%, transparent 64%);
    opacity: .3;
    transform: translateX(-80%);
    animation: unlock-light-sweep 2400ms cubic-bezier(.77,0,.175,1) infinite;
    pointer-events: none;
  }
  .widget-unlock-mark[data-complete="true"] :is(.widget-unlock-aura, .widget-unlock-light-sweep, .unlock-shine-light) { animation-play-state: paused; }
  .widget-unlock-mark[data-complete="true"] .widget-unlock-lens { transform: scale(.96); }
  @keyframes unlock-aura { 0%,100% { opacity: .45; transform: scale(.94); } 50% { opacity: .85; transform: scale(1.06); } }
  @keyframes unlock-shine { to { transform: rotate(360deg); } }
  @keyframes unlock-light-sweep { 0%,12% { transform: translateX(-80%); opacity: 0; } 35%,55% { opacity: .3; } 78%,100% { transform: translateX(80%); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) {
    .widget-unlock-mark :is(.widget-unlock-aura, .unlock-shine-light, .widget-unlock-light-sweep) { animation: none; }
    .widget-unlock-mark :is(.widget-unlock-lens, .widget-unlock-badge) { transition: none; transform: none !important; }
    .widget-unlock-light-sweep { display: none; }
  }
  @media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
    .widget-unlock-mark { --unlock-surface: #f1f6fa; --unlock-edge: #aac4d6; }
    .widget-unlock-lens { box-shadow: none; }
    .widget-unlock-aura, .widget-unlock-light-sweep, .unlock-shine-border, .unlock-shine-projection { display: none; }
  }
`;
