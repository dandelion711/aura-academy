export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function isAppleMobile(userAgent: string, platform: string, touchPoints: number) {
  return (
    /iPad|iPhone|iPod/.test(userAgent) ||
    (/Macintosh|MacIntel/.test(userAgent + platform) && touchPoints > 1)
  );
}

export function notificationPath(value: string, origin: string) {
  try {
    const url = new URL(value, origin);
    return url.origin === origin && url.pathname === "/portal"
      ? url.pathname + url.search
      : "/portal";
  } catch {
    return "/portal";
  }
}

export function applicationServerKey(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]{87}$/.test(value)) throw new Error("Push is not configured correctly.");
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/") + "=");
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  if (bytes.length !== 65 || bytes[0] !== 4) throw new Error("Push is not configured correctly.");
  return bytes;
}

export function sameApplicationServerKey(actual: ArrayBuffer | null, expected: Uint8Array) {
  if (!actual) return false;
  const bytes = new Uint8Array(actual);
  return (
    bytes.length === expected.length && bytes.every((value, index) => value === expected[index])
  );
}

export type BadgeNavigator = Navigator & {
  setAppBadge?: (count: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

export function updateAppBadge(count: number) {
  // Keep native notification-related APIs behind explicit device-notification opt-in.
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    if (!localStorage.getItem("aura-push-owner")) return;
  } catch {
    return;
  }
  const browser = navigator as BadgeNavigator;
  void (count > 0 ? browser.setAppBadge?.(count) : browser.clearAppBadge?.())?.catch(() => {});
}
