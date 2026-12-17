import { createContext, useContext } from "react";

export const studentPreviewRetryKey = "aura-student-preview-retry";

export const StartupReadyContext = createContext<{
  onReady: () => void;
  onError: () => void;
  startingStudentPreview: boolean;
} | null>(null);

export function usePortalStartupReady() {
  const startup = useContext(StartupReadyContext);
  if (!startup) throw new Error("usePortalStartupReady must be used within PortalStartupBoundary");
  return startup.onReady;
}
