import { useMemo, useState, type ReactNode } from "react";
import { PortalDetailContext, type PortalDetail } from "@/hooks/use-portal-detail";

export function PortalDetailProvider({ children }: { children: ReactNode }) {
  const [detail, setDetail] = useState<PortalDetail | null>(null);
  const value = useMemo(() => ({ detail, setDetail }), [detail]);
  return <PortalDetailContext.Provider value={value}>{children}</PortalDetailContext.Provider>;
}
