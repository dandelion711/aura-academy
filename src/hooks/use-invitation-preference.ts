import { useEffect, useState } from "react";

/** Storage keys keep installation and notification choices independent per account. */
export function useInvitationPreference(preferenceKey: string) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    try {
      if (
        localStorage.getItem(preferenceKey) === "never" ||
        sessionStorage.getItem(preferenceKey) === "later"
      )
        return;
    } catch {
      /* Dismissal still works when browser storage is unavailable. */
    }
    // Let the portal settle. Only a direct user action may open an OS prompt.
    const timer = window.setTimeout(() => setVisible(true), 1500);
    return () => window.clearTimeout(timer);
  }, [preferenceKey]);

  const remember = (permanently: boolean) => {
    try {
      if (permanently) localStorage.setItem(preferenceKey, "never");
      sessionStorage.setItem(preferenceKey, "later");
    } catch {
      /* Keep the choice usable without browser storage. */
    }
  };
  return { visible, setVisible, remember };
}
