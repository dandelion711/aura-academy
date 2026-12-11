import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { toast } from "sonner";
import { useAuth } from "./AuthProvider";
import { usePwa } from "./PwaProvider";
import { supabase } from "@/lib/supabase";
import { createRefreshQueue } from "@/lib/refresh-queue";
import { createPortalFreshness } from "@/lib/portal-freshness";
import { updateAppBadge } from "@/lib/pwa";
import {
  loadNotifications,
  unreadNotificationCount,
  markNotificationsRead,
  type PortalLocation,
  type PortalNotification,
} from "@/lib/notifications";

type NotificationContext = {
  recent: PortalNotification[];
  unread: number;
  error: string;
  loading: boolean;
  refreshVersion: number;
  dataVersion: number;
  refresh: () => Promise<void>;
  markRead: (id?: string) => Promise<void>;
};
const Context = createContext<NotificationContext | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user, demoMode } = useAuth();
  return (
    <NotificationSession
      key={`${user?.id ?? "anonymous"}/${demoMode}`}
      userId={user?.id}
      demoMode={demoMode}
    >
      {children}
    </NotificationSession>
  );
}

function contentKey(items: PortalNotification[]) {
  return JSON.stringify(
    items.map(({ id, kind, title, body, target, created_at, resolved_at }) => [
      id,
      kind,
      title,
      body,
      target,
      created_at,
      resolved_at,
    ]),
  );
}

function NotificationSession({
  children,
  userId,
  demoMode,
}: {
  children: ReactNode;
  userId?: string;
  demoMode: boolean;
}) {
  const { pushEnabled } = usePwa();
  const [recent, setRecent] = useState<PortalNotification[]>([]);
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (pushEnabled) updateAppBadge(unread);
  }, [pushEnabled, unread]);
  useEffect(() => () => updateAppBadge(0), []);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [dataVersion, setDataVersion] = useState(0);
  const queueRef = useRef<ReturnType<typeof createRefreshQueue> | null>(null);
  const refresh = useCallback(
    () => queueRef.current?.request({ force: true }) ?? Promise.resolve(),
    [],
  );
  useEffect(() => {
    let previousKey: string | undefined;
    let latest: PortalNotification[] = [];
    const freshness = createPortalFreshness();
    const queue = createRefreshQueue(async (request) => {
      let contentChanged = false;
      try {
        const [list, count] =
          demoMode || !userId
            ? [{ items: [] as PortalNotification[], total: 0 }, 0]
            : await Promise.all([
                loadNotifications({ size: 6, unread: true }),
                unreadNotificationCount(),
              ]);
        if (!request.isCurrent()) return;
        const key = `${list.total}/${contentKey(list.items)}`;
        contentChanged = previousKey !== undefined && key !== previousKey;
        previousKey = key;
        latest = list.items;
        setRecent((current) =>
          JSON.stringify(current) === JSON.stringify(list.items) ? current : list.items,
        );
        setUnread(count);
        setError("");
        // The full inbox can have changes outside the six-item bell preview.
        setRefreshVersion((value) => value + 1);
      } catch (caught) {
        if (request.isCurrent())
          setError(caught instanceof Error ? caught.message : "Notifications could not be loaded");
      } finally {
        if (request.isCurrent()) {
          setLoading(false);
          if (request.refreshPortal || contentChanged) {
            freshness.refreshed();
            setDataVersion((value) => value + 1);
          }
        }
      }
    });
    queueRef.current = queue;
    void queue.request();
    const onFocus = () => {
      if (document.visibilityState === "visible")
        void queue.request({ refreshPortal: freshness.due("focus") });
    };
    const onOnline = () => {
      if (document.visibilityState === "visible") void queue.request({ refreshPortal: true });
    };
    const onPoll = () => {
      if (document.visibilityState === "visible")
        void queue.request({ refreshPortal: freshness.due("poll") });
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onFocus);
    const timer = window.setInterval(onPoll, 60_000);
    const channel =
      !demoMode && userId && supabase
        ? supabase
            .channel(`inbox:${userId}`)
            .on(
              "postgres_changes",
              {
                event: "*",
                schema: "public",
                table: "notifications",
                filter: `recipient_id=eq.${userId}`,
              },
              (payload) => {
                const updated = payload.new as PortalNotification;
                const previous = latest.find((item) => item.id === updated.id);
                const refreshPortal =
                  payload.eventType !== "UPDATE" ||
                  !previous ||
                  contentKey([previous]) !== contentKey([updated]);
                void queue.request({ refreshPortal, force: true });
              },
            )
            .subscribe((status) => {
              if (status === "SUBSCRIBED") void queue.request();
            })
        : null;
    return () => {
      queue.dispose();
      if (queueRef.current === queue) queueRef.current = null;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onFocus);
      if (channel) void supabase?.removeChannel(channel);
    };
  }, [userId, demoMode]);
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
  const search = useSearch({ strict: false }) as PortalLocation;
  const navigate = useNavigate();
  const markedNoticesRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const notice = search.notice;
    if (demoMode || !userId || typeof notice !== "string" || !notice) return;
    if (markedNoticesRef.current.has(notice)) return;
    markedNoticesRef.current.add(notice);
    void markRead(notice);
    const { notice: _removed, ...rest } = search;
    void navigate({ to: "/portal", search: rest, replace: true });
  }, [demoMode, userId, search, markRead, navigate]);
  return (
    <Context.Provider
      value={{ recent, unread, error, loading, refreshVersion, dataVersion, refresh, markRead }}
    >
      {children}
    </Context.Provider>
  );
}

export function useNotifications() {
  const value = useContext(Context);
  if (!value) throw new Error("NotificationProvider is required");
  return value;
}
