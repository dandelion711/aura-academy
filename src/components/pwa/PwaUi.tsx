import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { usePwa } from "@/context/PwaProvider";
import { useAuth } from "@/context/AuthProvider";
import { useLocale } from "@/i18n/LocaleProvider";
import { usePortalCatalog } from "@/i18n/use-portal-catalog";
import { translatePortal } from "@/i18n/portal-messages";
import { disablePush, enablePush, pushPublicKey } from "@/lib/web-push";
import { canOfferInstallation, installGuide } from "@/lib/pwa-install";
import { applicationServerKey, notificationPath } from "@/lib/pwa";
import { markNotificationsRead, type PortalLocation } from "@/lib/notifications";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const PwaSettingsDialog = lazy(() =>
  import("./PwaSettingsDialog").then((module) => ({ default: module.PwaSettingsDialog })),
);
const InstallInvitation = lazy(() =>
  import("./InstallInvitation").then((module) => ({ default: module.InstallInvitation })),
);
const NotificationInvitation = lazy(() =>
  import("./NotificationInvitation").then((module) => ({ default: module.NotificationInvitation })),
);

function invitationAllowed(kind: "install" | "notification", userId: string) {
  try {
    const key = `aura-${kind}-invitation:${userId}`;
    return localStorage.getItem(key) !== "never" && sessionStorage.getItem(key) !== "later";
  } catch {
    return true;
  }
}

function hasActiveDialogOrUnsavedForm() {
  if (typeof document === "undefined") return false;
  if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return true;
  const forms = document.querySelectorAll("form");
  for (const form of forms) {
    if (form.closest("nav, header")) continue;
    const fields = form.querySelectorAll<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >("input:not([type='hidden']):not([type='submit']):not([type='button']), textarea, select");
    for (const field of fields) {
      if (
        field instanceof HTMLInputElement &&
        (field.type === "checkbox" || field.type === "radio")
      ) {
        if (field.checked !== field.defaultChecked) return true;
      } else if (field instanceof HTMLSelectElement) {
        if (Array.from(field.options).some((opt) => opt.selected !== opt.defaultSelected)) {
          return true;
        }
      } else if (field.value !== field.defaultValue) {
        return true;
      }
    }
  }
  return false;
}

export function PwaUi() {
  const pwa = usePwa();
  const { user, demoMode } = useAuth();
  const { locale } = useLocale();
  usePortalCatalog(locale);
  const tr = (message: string) => translatePortal(locale, message);
  const { pathname, search } = useRouterState({ select: (state) => state.location });
  const portalSearch = search as Record<string, unknown>;
  const overview =
    pathname === "/portal" &&
    (!portalSearch.view || portalSearch.view === "overview") &&
    !portalSearch.report &&
    !portalSearch.lesson &&
    !portalSearch.announcement &&
    !portalSearch.cohort;
  const navigate = useNavigate();
  const userId = user?.id;
  const installInvitationAllowed = useMemo(
    () => Boolean(overview && userId && invitationAllowed("install", userId)),
    [userId, overview],
  );
  const notificationInvitationAllowed = useMemo(
    () => Boolean(overview && userId && invitationAllowed("notification", userId)),
    [userId, overview],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [testQueued, setTestQueued] = useState(false);
  const [settingsView, setSettingsView] = useState<"menu" | "app" | "account">("menu");
  const [pendingNotificationId, setPendingNotificationId] = useState<string | null>(null);
  const notificationPermission = pwa.notificationPermission;
  const pushSupported = Boolean(
    pwa.registration?.pushManager && typeof Notification !== "undefined",
  );
  const needsAppleInstall = pwa.appleMobile && !pwa.installed;
  const installationGuide =
    typeof navigator === "undefined"
      ? "unsupported"
      : installGuide(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
  const canOfferInstall = canOfferInstallation(installationGuide, pwa.canInstall);
  const notificationStatus = !pwa.secureContext
    ? "Notifications need a secure HTTPS address. Open Aura over HTTPS; a local network HTTP address cannot receive push notifications."
    : needsAppleInstall
      ? "On iPhone and iPad, add Aura to your Home Screen and open it there before enabling notifications."
      : pwa.registrationError
        ? "Offline support could not start. Reconnect and reload to try again."
        : typeof window !== "undefined" &&
            (!("serviceWorker" in navigator) || typeof Notification === "undefined")
          ? "Device notifications are unavailable in this browser. Try an updated browser or installed app."
          : !pwa.registration || !pwa.pushConfigurationLoaded
            ? "Preparing notifications on this device…"
            : !pushSupported
              ? "Device notifications are unavailable in this browser. Try an updated browser or installed app."
              : null;
  useEffect(() => {
    if (!pwa.settingsOpen) {
      setSettingsView("menu");
      setError("");
    }
  }, [pwa.settingsOpen]);
  useEffect(() => {
    setTestQueued(false);
  }, [userId]);
  useEffect(() => {
    if (!testQueued) return;
    const timer = window.setTimeout(() => setTestQueued(false), 60000);
    return () => window.clearTimeout(timer);
  }, [testQueued]);
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "OPEN_NOTIFICATION" || typeof event.data.url !== "string") return;
      const notificationId =
        typeof event.data.notificationId === "string" ? event.data.notificationId : null;
      const safePath = notificationPath(event.data.url, window.location.origin);
      if (!hasActiveDialogOrUnsavedForm()) {
        const url = new URL(safePath, window.location.origin);
        const target: PortalLocation = Object.fromEntries(url.searchParams.entries());
        const idToMark =
          notificationId ?? (typeof target.notice === "string" ? target.notice : null);
        if (idToMark && userId && !demoMode) {
          void markNotificationsRead(idToMark).catch(() => {});
        }
        setPendingNotificationId(null);
        pwa.clearNotificationLink();
        void navigate({ to: "/portal", search: target });
      } else {
        setPendingNotificationId(notificationId);
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [demoMode, navigate, pwa, userId]);

  const togglePush = async () => {
    if (!pwa.registration || !user || demoMode || notificationStatus) return false;
    setBusy(true);
    setError("");
    try {
      if (pwa.pushEnabled) await disablePush(pwa.registration);
      else {
        if (!pushPublicKey)
          throw new Error(
            "Device notifications are not configured by your school yet. Your in-app inbox remains available.",
          );
        applicationServerKey(pushPublicKey);
        // Safari requires the permission request directly from this click.
        const permission =
          Notification.permission === "granted"
            ? "granted"
            : await Notification.requestPermission();
        pwa.refreshPush();
        if (permission !== "granted")
          throw new Error("Allow notifications in your browser or device settings.");
        await enablePush(pwa.registration, user.id, locale);
      }
      pwa.refreshPush();
      return true;
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Notifications could not be enabled. Please try again.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {overview &&
        !pwa.installed &&
        pwa.online &&
        pwa.secureContext &&
        canOfferInstall &&
        pwa.installationReady &&
        user &&
        !demoMode &&
        !pwa.settingsOpen &&
        !pwa.notificationLink &&
        installInvitationAllowed && (
          <Suspense fallback={null}>
            <InstallInvitation
              key={`install-invitation:${user.id}`}
              userId={user.id}
              onAdd={async () => {
                if (pwa.canInstall) {
                  const result = await pwa.install();
                  if (result !== "unavailable") return result;
                }
                setSettingsView("app");
                pwa.setSettingsOpen(true);
                return "guided";
              }}
            />
          </Suspense>
        )}

      {overview &&
        pwa.online &&
        user &&
        !demoMode &&
        !pwa.pushEnabled &&
        !notificationStatus &&
        notificationPermission !== "denied" &&
        !pwa.settingsOpen &&
        !pwa.notificationLink &&
        notificationInvitationAllowed && (
          <Suspense fallback={null}>
            <NotificationInvitation
              key={`notification-invitation:${user.id}`}
              userId={user.id}
              busy={busy}
              error={error}
              onAccept={togglePush}
            />
          </Suspense>
        )}

      {pwa.settingsOpen && (
        <Suspense fallback={null}>
          <PwaSettingsDialog
            key={user?.id ?? "signed-out"}
            initialView={settingsView}
            notificationStatus={notificationStatus}
            busy={busy}
            error={error}
            onError={setError}
            onBusy={setBusy}
            testQueued={testQueued}
            onTestQueued={setTestQueued}
            togglePush={togglePush}
          />
        </Suspense>
      )}

      <Dialog
        open={Boolean(pwa.notificationLink)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingNotificationId(null);
            pwa.clearNotificationLink();
          }
        }}
      >
        <DialogContent closeLabel={tr("Close")}>
          <DialogHeader>
            <DialogTitle>{tr("Open notification")}</DialogTitle>
            <DialogDescription>
              {tr("Save any unfinished work before opening this notification.")}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap justify-end gap-3">
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => {
                setPendingNotificationId(null);
                pwa.clearNotificationLink();
              }}
            >
              {tr("Later")}
            </Button>
            <Button
              className="min-h-11"
              onClick={() => {
                const url = new URL(pwa.notificationLink ?? "/portal", window.location.origin);
                const target: PortalLocation = Object.fromEntries(url.searchParams.entries());
                const idToMark =
                  pendingNotificationId ??
                  (typeof target.notice === "string" ? target.notice : null);
                if (idToMark && userId && !demoMode) {
                  void markNotificationsRead(idToMark).catch(() => {});
                }
                setPendingNotificationId(null);
                pwa.clearNotificationLink();
                void navigate({ to: "/portal", search: target });
              }}
            >
              {tr("Open notification")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
