import { widgetUnlockStyles } from "./widget-unlock-styles";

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
  .aura-startup-overlay { position: fixed; inset: 0; z-index: 100; }
  .aura-startup-logo { display: block; width: 140px; height: auto; margin-bottom: 42px; }
  .aura-startup-spinner { width: 128px; height: 128px; margin-bottom: 32px; }
  .aura-startup p { margin: 0; font: inherit; color: #47657b; }
  ${widgetUnlockStyles}
`;
