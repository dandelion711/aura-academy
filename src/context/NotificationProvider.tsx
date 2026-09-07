import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { useAuth } from "./AuthProvider";
import { supabase } from "@/lib/supabase";
import {
  loadNotifications,
  unreadNotificationCount,
  markNotificationsRead,
  type PortalNotification,
} from "@/lib/notifications";

type NotificationContext = {
  recent: PortalNotification[];
  unread: number;
  error: string;
  loading: boolean;
  refreshVersion: number;
  refresh: () => Promise<void>;
  markRead: (id?: string) => Promise<void>;
};
const Context = createContext<NotificationContext | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user, demoMode } = useAuth();
  const [recent, setRecent] = useState<PortalNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const [list, count] = demoMode
        ? [{ items: [] }, 0]
        : await Promise.all([loadNotifications({ size: 6 }), unreadNotificationCount()]);
      if (request !== sequence.current) return;
      setRecent(list.items);
      setUnread(count);
      setError("");
      setRefreshVersion((value) => value + 1);
    } catch (caught) {
      if (request === sequence.current)
        setError(caught instanceof Error ? caught.message : "Notifications could not be loaded");
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }, [demoMode]);
  useEffect(() => {
    const requests = sequence;
    void refresh();
    const onFocus = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    const timer = window.setInterval(onFocus, 60_000);
    const channel =
      !demoMode && user && supabase
        ? supabase
            .channel(`inbox:${user.id}`)
            .on(
              "postgres_changes",
              {
                event: "*",
                schema: "public",
                table: "notifications",
                filter: `recipient_id=eq.${user.id}`,
              },
              () => void refresh(),
            )
            .subscribe((status) => {
              if (status === "SUBSCRIBED") void refresh();
            })
        : null;
    return () => {
      requests.current++;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      if (channel) void supabase?.removeChannel(channel);
    };
  }, [user, demoMode, refresh]);
  const markRead = useCallback(
    async (id?: string) => {
      try {
        await markNotificationsRead(id);
        await refresh();
      } catch (caught) {
        toast.error(caught instanceof Error ? caught.message : "Could not mark notifications read");
      }
    },
    [refresh],
  );
  return (
    <Context.Provider value={{ recent, unread, error, loading, refreshVersion, refresh, markRead }}>
      {children}
    </Context.Provider>
  );
}

export function useNotifications() {
  const value = useContext(Context);
  if (!value) throw new Error("NotificationProvider is required");
  return value;
}
