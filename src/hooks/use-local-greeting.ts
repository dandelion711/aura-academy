import { useSyncExternalStore } from "react";
import type { PortalMessage } from "@/i18n/portal-messages";

function currentGreeting(): PortalMessage {
  const hour = new Date().getHours();
  return hour < 12
    ? "Good morning, {value0}."
    : hour < 18
      ? "Good afternoon, {value0}."
      : "Good evening, {value0}.";
}

function subscribe(notify: () => void) {
  const interval = window.setInterval(notify, 60_000);
  window.addEventListener("focus", notify);
  document.addEventListener("visibilitychange", notify);
  return () => {
    window.clearInterval(interval);
    window.removeEventListener("focus", notify);
    document.removeEventListener("visibilitychange", notify);
  };
}

const serverGreeting = (): PortalMessage => "Welcome back, {value0}.";

export function useLocalGreeting() {
  // Hydration matches the server; subsequent client mounts read local time immediately.
  return useSyncExternalStore(subscribe, currentGreeting, serverGreeting);
}
