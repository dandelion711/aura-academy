// Run synchronously in the SSR head, before stylesheets and the application bundle.
// The server cannot reliably distinguish browser tabs from installed PWA windows.
export const domainRedirectScript = `(() => {
  if (window.location.hostname !== "aura-academy.yaroslav-dolzhenkov.workers.dev") return;
  if (navigator.standalone || document.referrer.startsWith("android-app://")) return;
  if (typeof window.matchMedia === "function" && window.matchMedia(
    "(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui), (display-mode: window-controls-overlay)"
  ).matches) return;
  window.location.replace("https://aura-academy.uk" + window.location.pathname + window.location.search + window.location.hash);
})();`;
