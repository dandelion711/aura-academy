import { useEffect, useState } from "react";
import type { PortalMessage } from "@/i18n/portal-messages";

export function useLocalGreeting() {
  // The browser supplies local time after hydration; the server cannot know it.
  const [greeting, setGreeting] = useState<PortalMessage>("Welcome back, {value0}.");

  useEffect(() => {
    const updateGreeting = () => {
      const hour = new Date().getHours();
      setGreeting(
        hour < 12
          ? "Good morning, {value0}."
          : hour < 18
            ? "Good afternoon, {value0}."
            : "Good evening, {value0}.",
      );
    };

    updateGreeting();
    const interval = window.setInterval(updateGreeting, 60_000);
    window.addEventListener("focus", updateGreeting);
    document.addEventListener("visibilitychange", updateGreeting);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", updateGreeting);
      document.removeEventListener("visibilitychange", updateGreeting);
    };
  }, []);

  return greeting;
}
