import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type Dispatch,
  type SetStateAction,
} from "react";

export type PortalDetail = { owner: symbol; title: string; onBack: () => void };
export const PortalDetailContext = createContext<{
  detail: PortalDetail | null;
  setDetail: Dispatch<SetStateAction<PortalDetail | null>>;
}>({ detail: null, setDetail: () => {} });

export function usePortalDetailInfo() {
  return useContext(PortalDetailContext).detail;
}

/** Let every detail workspace supply its name and parent navigation to the portal shell. */
export function usePortalDetail(title: string | undefined, onBack: () => void) {
  const { setDetail } = useContext(PortalDetailContext);
  const back = useRef(onBack);
  useEffect(() => {
    back.current = onBack;
  }, [onBack]);
  useEffect(() => {
    if (!title) return;
    const owner = Symbol("portal-detail");
    setDetail({ owner, title, onBack: () => back.current() });
    return () => setDetail((current) => (current?.owner === owner ? null : current));
  }, [title, setDetail]);
}
