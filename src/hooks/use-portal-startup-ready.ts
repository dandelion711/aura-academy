import { createContext, useContext } from "react";

export const StartupReadyContext = createContext<(() => void) | null>(null);

export function usePortalStartupReady() {
  const onReady = useContext(StartupReadyContext);
  if (!onReady) throw new Error("usePortalStartupReady must be used within PortalStartupBoundary");
  return onReady;
}
