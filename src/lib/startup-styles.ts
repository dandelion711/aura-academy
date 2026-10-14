// Sent in the server-rendered head so startup does not depend on the app stylesheet.
export const startupStyles = `
  html { background: #faf8f4; }
  body { margin: 0; }
  @media (display-mode: standalone) {
    html, body { background: #f3f6fa; }
  }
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
    background: #f3f6fa;
    color: #173c5a;
    font: 14px/1.5 system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
    text-align: center;
  }
  .aura-startup-spinner {
    width: 32px;
    height: 32px;
    box-sizing: border-box;
    border: 2px solid #cbd5e1;
    border-top-color: #0369a1;
    border-radius: 50%;
    animation: aura-startup-spin 0.8s linear infinite;
  }
  .aura-startup p { margin: 0; font: inherit; }
  @keyframes aura-startup-spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) {
    .aura-startup-spinner { animation: none; }
  }
`;
