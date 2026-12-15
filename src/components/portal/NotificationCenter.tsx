import { usePortalAppearance } from "@/hooks/use-portal-appearance";
import { GlassButton, GlassSpinner, GlassSwitch } from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import { PortalActionMenu, type PortalActionMenuProps } from "@/components/ui/portal-action-menu";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { NotificationOperations } from "./MonthlyEvaluations";
import { BackgroundRefreshNotice } from "./BackgroundRefreshNotice";
import { PortalErrorMessage } from "./PortalErrorMessage";
import { PageHeader } from "./StaffPortalPrimitives";
import { useEffect, useId, useMemo, useState } from "react";
import { Bell, CheckCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/context/AuthProvider";
import { useNotifications } from "@/context/NotificationProvider";
import { usePortalLocation } from "@/hooks/use-portal-location";
import {
  loadNotifications,
  notificationKindsForRole,
  notificationLabels,
  type NotificationKind,
  type PortalNotification,
} from "@/lib/notifications";

import { notificationBody, notificationTitle } from "@/lib/notification-presentation";

function NotificationSummary({
  item,
  glass = false,
}: {
  item: PortalNotification;
  glass?: boolean;
}) {
  const { tr, intlLocale } = usePortalI18n();
  const isUnread = !item.read_at && !item.resolved_at;

  return (
    <>
      <span
        aria-hidden="true"
        className={
          glass
            ? `aura-notification-dot ${isUnread ? "aura-notification-dot-unread" : ""}`
            : `mt-1 h-2 w-2 shrink-0 rounded-full ${isUnread ? "bg-sky-600" : "bg-slate-200"}`
        }
      />
      <span className="min-w-0">
        <span
          className={
            glass
              ? "aura-notification-title block text-sm font-semibold"
              : "block text-sm font-semibold"
          }
        >
          {notificationTitle(item, intlLocale)}
        </span>
        <span
          className={
            glass
              ? "aura-notification-body mt-1 block text-xs leading-5"
              : "mt-1 block text-xs leading-5 text-muted-foreground"
          }
        >
          {notificationBody(item, intlLocale)}
        </span>
        <span
          className={
            glass
              ? "aura-notification-meta mt-2 block text-[11px] leading-5"
              : "mt-2 block text-[11px] leading-5 text-muted-foreground"
          }
        >
          {new Date(item.created_at).toLocaleString(intlLocale)} ·{" "}
          {tr(notificationLabels[item.kind])} ·{" "}
          {item.resolved_at ? tr("Done") : item.read_at ? tr("Read") : tr("Unread")}
        </span>
      </span>
    </>
  );
}

function NotificationItem({
  item,
  onOpen,
  glass = false,
}: {
  item: PortalNotification;
  onOpen: () => void;
  glass?: boolean;
}) {
  const isUnread = !item.read_at && !item.resolved_at;
  return (
    <button
      type="button"
      onClick={onOpen}
      data-unread={glass && isUnread ? "" : undefined}
      className={
        glass
          ? "aura-inbox-row"
          : "flex w-full items-start gap-3 rounded-xl p-3 text-left hover:bg-sky-50"
      }
    >
      <NotificationSummary item={item} glass={glass} />
    </button>
  );
}

export function NotificationBell({ glass: requestedGlass = false }: { glass?: boolean }) {
  const appearance = usePortalAppearance();
  const glass = requestedGlass && appearance === "glass";

  const { tr, number } = usePortalI18n();

  const { recent, unread, error, loading, refresh, markRead } = useNotifications();
  const { open, setActive } = usePortalLocation();
  if (glass) {
    const label = unread
      ? tr("Open notifications. Unread: {count}.", { count: number(unread) })
      : tr("Open notifications");
    const items: PortalActionMenuProps["items"] = [
      {
        disabled: true,
        label: (
          <span className="aura-menu-heading aura-menu-count-heading">
            {tr("Notifications")}
            <span className="aura-menu-unread-count text-xs" aria-live="polite">
              {tr("Unread: {count}", { count: number(unread) })}
            </span>
          </span>
        ),
      },
      "separator",
    ];
    if (error)
      items.push(
        {
          disabled: true,
          label: (
            <span role="alert" className="aura-menu-heading aura-menu-error text-xs">
              <PortalErrorMessage error={error} fallback="Could not load notifications" />
            </span>
          ),
        },
        { label: tr("Try again"), onSelect: () => void refresh() },
      );
    if (!(error && !recent.length)) {
      if (loading)
        items.push({
          disabled: true,
          label: (
            <span className="aura-menu-heading aura-menu-loading" role="status">
              <GlassSpinner size="sm" aria-hidden="true" />
              <span>{tr("Loading…")}</span>
            </span>
          ),
        });
      else if (!recent.length)
        items.push({
          disabled: true,
          label: (
            <span className="aura-menu-heading aura-notification-body">
              {tr("No unread notifications.")}
            </span>
          ),
        });
      else
        items.push(
          ...recent.map((item) => ({
            label: (
              <span className="aura-menu-notification">
                <NotificationSummary item={item} glass />
              </span>
            ),
            onSelect: () => {
              open(item.target);
              void markRead(item.id);
            },
          })),
        );
    }
    items.push("separator");
    if (unread > 0)
      items.push({
        label: tr("Mark all read"),
        icon: <CheckCheck aria-hidden="true" />,
        onSelect: () => void markRead(),
      });
    items.push({ label: tr("View all notifications"), onSelect: () => setActive("notifications") });
    return (
      <PortalActionMenu
        aria-label={label}
        className="aura-menu-notifications"
        align="end"
        width={380}
        icon={
          <span className="aura-menu-trigger-content">
            <Bell aria-hidden="true" />
            {unread > 0 && <span className="aura-menu-badge">{unread > 99 ? "99+" : unread}</span>}
          </span>
        }
        items={items}
      />
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={
            unread
              ? tr("Open notifications. Unread: {count}.", { count: number(unread) })
              : tr("Open notifications")
          }
          variant="ghost"
          size="icon"
          className="relative rounded-xl bg-white/40"
        >
          <Bell className="h-[18px] w-[18px]" />
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 rounded-full bg-sky-700 px-1.5 text-[10px] text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="notification-menu w-[min(380px,calc(100vw-24px))] rounded-2xl p-2"
      >
        <DropdownMenuLabel className="flex justify-between">
          {tr("Notifications")}{" "}
          <span className="text-xs text-sky-700" aria-live="polite">
            {tr("Unread: {count}", { count: number(unread) })}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <div className="min-h-0 overflow-y-auto overscroll-contain">
          {error && recent.length > 0 && (
            <BackgroundRefreshNotice error={error} onRetry={() => void refresh()} />
          )}
          {error && !recent.length ? (
            <div className="p-3 text-xs text-red-700">
              <PortalErrorMessage error={error} fallback="Could not load notifications" />
              <Button variant="ghost" onClick={() => void refresh()}>
                {tr("Try again")}
              </Button>
            </div>
          ) : loading ? (
            <p className="p-4 text-sm">{tr("Loading…")}</p>
          ) : !recent.length ? (
            <p className="p-4 text-sm text-slate-500">{tr("No unread notifications.")}</p>
          ) : (
            recent.map((item) => (
              <DropdownMenuItem
                key={item.id}
                className="items-start gap-3 rounded-xl p-3"
                onSelect={() => {
                  open(item.target);
                  void markRead(item.id);
                }}
              >
                <NotificationSummary item={item} />
              </DropdownMenuItem>
            ))
          )}
        </div>
        <DropdownMenuSeparator />
        {unread > 0 && (
          <DropdownMenuItem onSelect={() => void markRead()}>
            <CheckCheck className="h-4 w-4" /> {tr("Mark all read")}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => setActive("notifications")}>
          {tr("View all notifications")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function NotificationInbox({ glass: requestedGlass = false }: { glass?: boolean }) {
  const appearance = usePortalAppearance();
  const glass = requestedGlass && appearance === "glass";
  const { tr, count } = usePortalI18n();
  const unreadSwitchId = useId();

  const { user } = useAuth();
  const { refreshVersion, markRead, unread } = useNotifications();
  const { open } = usePortalLocation();
  const allowedKinds = useMemo(() => notificationKindsForRole(user?.role), [user?.role]);
  const [kind, setKind] = useState<NotificationKind | "all">("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(0);
  const queryKey = `${kind}/${unreadOnly}/${page}`;
  const [data, setData] = useState<{
    items: PortalNotification[];
    total: number;
    key: string | null;
  }>({
    items: [],
    total: 0,
    key: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (kind !== "all" && !allowedKinds.includes(kind)) setKind("all");
  }, [kind, allowedKinds]);
  useEffect(() => {
    setPage(0);
  }, [kind, unreadOnly]);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    loadNotifications({ kind: kind === "all" ? undefined : kind, unread: unreadOnly, page })
      .then((result) => {
        if (!cancelled) {
          setData({ ...result, key: queryKey });
          if (page > 0 && page * 20 >= result.total)
            setPage(Math.max(0, Math.ceil(result.total / 20) - 1));
          setError("");
        }
      })
      .catch((caught) => {
        if (!cancelled) setError(caught.message ?? "Could not load notifications");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [kind, unreadOnly, page, queryKey, refreshVersion, retry]);
  return (
    <div className="space-y-4">
      {glass && (
        <PageHeader
          eyebrow={tr("Activity")}
          title={tr("Notifications")}
          action={
            <GlassButton
              type="button"
              size="md"
              className="min-h-11"
              icon={<CheckCheck className="h-4 w-4" aria-hidden="true" />}
              disabled={!unread}
              onClick={() => void markRead()}
            >
              {tr("Mark all read")}
            </GlassButton>
          }
        />
      )}
      <NotificationOperations />
      <section
        className={`portal-card rounded-[22px] p-5 sm:p-7 ${glass ? "aura-inbox-card" : ""}`}
      >
        {!glass && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-serif text-3xl">{tr("Notifications")}</h1>
            </div>
            <Button variant="outline" disabled={!unread} onClick={() => void markRead()}>
              <CheckCheck className="mr-2 h-4 w-4" /> {tr("Mark all read")}
            </Button>
          </div>
        )}
        <div className="my-5 flex flex-wrap items-center gap-3">
          {allowedKinds.length > 1 &&
            (glass ? (
              <GlassClassSelect
                label={tr("Notification type")}
                value={kind}
                onValueChange={(value) => setKind(value as NotificationKind | "all")}
                className="w-auto min-w-[180px]"
                options={[
                  { value: "all", label: tr("All types") },
                  ...allowedKinds.map((value) => ({
                    value,
                    label: tr(notificationLabels[value]),
                  })),
                ]}
              />
            ) : (
              <select
                aria-label={tr("Notification type")}
                value={kind}
                onChange={(e) => setKind(e.target.value as NotificationKind | "all")}
                className="min-h-11 rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="all">{tr("All types")}</option>
                {allowedKinds.map((value) => (
                  <option key={value} value={value}>
                    {tr(notificationLabels[value])}
                  </option>
                ))}
              </select>
            ))}
          {glass ? (
            <div className="aura-inbox-switch-row">
              <GlassSwitch
                id={unreadSwitchId}
                checked={unreadOnly}
                onCheckedChange={setUnreadOnly}
                aria-labelledby={`${unreadSwitchId}-label`}
              />
              <label
                id={`${unreadSwitchId}-label`}
                htmlFor={unreadSwitchId}
                className="aura-inbox-switch-label"
              >
                {tr("Unread only")}
              </label>
            </div>
          ) : (
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={unreadOnly}
                onChange={(e) => setUnreadOnly(e.target.checked)}
              />
              {tr("Unread only")}
            </label>
          )}
        </div>
        {error && data.key === queryKey && (
          <BackgroundRefreshNotice error={error} onRetry={() => setRetry((v) => v + 1)} />
        )}
        {error && data.key !== queryKey ? (
          <div className={glass ? "aura-inbox-error" : "text-red-700"} role="alert">
            <PortalErrorMessage error={error} fallback="Could not load notifications" />
            {glass ? (
              <div className="mt-3">
                <GlassButton type="button" size="md" onClick={() => setRetry((v) => v + 1)}>
                  {tr("Try again")}
                </GlassButton>
              </div>
            ) : (
              <Button variant="ghost" onClick={() => setRetry((v) => v + 1)}>
                {tr("Try again")}
              </Button>
            )}
          </div>
        ) : data.key === null || (loading && !data.items.length) ? (
          glass ? (
            <div className="aura-inbox-loading" role="status">
              <GlassSpinner size="md" aria-hidden="true" />
              <span>{tr("Loading notifications…")}</span>
            </div>
          ) : (
            <p className="py-8 text-slate-500" role="status">
              {tr("Loading notifications…")}
            </p>
          )
        ) : data.items.length ? (
          <div aria-busy={loading || undefined} className="relative">
            {loading &&
              (glass ? (
                <div className="aura-inbox-refreshing" role="status">
                  <GlassSpinner size="sm" aria-hidden="true" />
                  <span>{tr("Loading notifications…")}</span>
                </div>
              ) : (
                <p className="mb-2 text-xs text-slate-500" role="status">
                  {tr("Loading notifications…")}
                </p>
              ))}
            <div
              className={`${glass ? "aura-inbox-list" : "divide-y"} transition-opacity ${loading ? "pointer-events-none opacity-60" : ""}`}
            >
              {data.items.map((item) => (
                <NotificationItem
                  key={item.id}
                  item={item}
                  glass={glass}
                  onOpen={() => {
                    open(item.target);
                    void markRead(item.id);
                  }}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="py-10 text-center">
            <p className={glass ? "aura-overlay-muted" : "text-slate-500"}>
              {unreadOnly
                ? tr(
                    kind === "all"
                      ? "No unread notifications."
                      : "No unread notifications of this type.",
                  )
                : tr(
                    kind !== "all"
                      ? "No notifications match these filters."
                      : "No notifications yet.",
                  )}
            </p>
            {(unreadOnly || kind !== "all") &&
              (glass ? (
                <GlassButton
                  type="button"
                  size="md"
                  className="mt-4 min-h-11"
                  onClick={() => {
                    setKind("all");
                    setUnreadOnly(false);
                  }}
                >
                  {tr("Show all notifications")}
                </GlassButton>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-4 min-h-11"
                  onClick={() => {
                    setKind("all");
                    setUnreadOnly(false);
                  }}
                >
                  {tr("Show all notifications")}
                </Button>
              ))}
          </div>
        )}
        <div
          className={
            glass
              ? "aura-inbox-footer mt-5 flex items-center justify-between pt-4 text-xs"
              : "mt-5 flex items-center justify-between border-t pt-4 text-xs text-slate-500"
          }
        >
          <span>{count("notifications", data.total)}</span>
          <div className="flex gap-2">
            {glass ? (
              <>
                <GlassButton
                  type="button"
                  size="md"
                  className="aura-glass-icon"
                  aria-label={tr("Previous page")}
                  icon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
                  disabled={page === 0 || loading}
                  onClick={() => setPage((v) => v - 1)}
                />
                <GlassButton
                  type="button"
                  size="md"
                  className="aura-glass-icon"
                  aria-label={tr("Next page")}
                  icon={<ChevronRight className="h-4 w-4" aria-hidden="true" />}
                  disabled={(page + 1) * 20 >= data.total || loading}
                  onClick={() => setPage((v) => v + 1)}
                />
              </>
            ) : (
              <>
                <Button
                  aria-label={tr("Previous page")}
                  variant="outline"
                  size="icon"
                  disabled={page === 0 || loading}
                  onClick={() => setPage((v) => v - 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  aria-label={tr("Next page")}
                  variant="outline"
                  size="icon"
                  disabled={(page + 1) * 20 >= data.total || loading}
                  onClick={() => setPage((v) => v + 1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
