import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { WifiOff } from "lucide-react";
import { usePwa } from "@/context/PwaProvider";
import { useAuth } from "@/context/AuthProvider";
import { useI18n } from "@/i18n/I18nProvider";
import { translatePortal } from "@/i18n/portal-messages";
import { disablePush, enablePush, pushPublicKey } from "@/lib/web-push";
import { installGuide } from "@/lib/pwa-install";
import { applicationServerKey } from "@/lib/pwa";
import type { PortalLocation } from "@/lib/notifications";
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

export function PwaUi() {
  const pwa = usePwa();
  const { user, demoMode } = useAuth();
  const { locale } = useI18n();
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
  const [updateOpen, setUpdateOpen] = useState(false);
  const [settingsView, setSettingsView] = useState<"menu" | "app" | "account">("menu");
  const notificationPermission = pwa.notificationPermission;
  const pushSupported = Boolean(
    pwa.registration?.pushManager && typeof Notification !== "undefined",
  );
  const needsAppleInstall = pwa.appleMobile && !pwa.installed;
  const installationGuide =
    typeof navigator === "undefined"
      ? "unsupported"
      : installGuide(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
  const canOfferInstall =
    pwa.canInstall || (installationGuide !== "unsupported" && installationGuide !== "in-app");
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
    if (!pwa.waiting || pwa.installed) setUpdateOpen(false);
  }, [pwa.waiting, pwa.installed]);
  useEffect(() => {
    setTestQueued(false);
  }, [userId]);
  useEffect(() => {
    if (!testQueued) return;
    const timer = window.setTimeout(() => setTestQueued(false), 60000);
    return () => window.clearTimeout(timer);
  }, [testQueued]);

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
      <div className="pwa-notices" aria-label={tr("App status")}>
        {!pwa.online && (
          <div role="status" className="pwa-notice">
            <WifiOff aria-hidden="true" className="h-5 w-5 shrink-0" />
            <p className="text-sm">{tr("You’re offline. Changes need a connection.")}</p>
          </div>
        )}
        {pwa.waiting && pwa.online && !pwa.installed && (
          <div role="status" className="pwa-notice">
            <p className="flex-1 text-sm">{tr("An app update is ready.")}</p>
            <Button
              variant="outline"
              className="min-h-11 shrink-0"
              onClick={() => setUpdateOpen(true)}
            >
              {tr("Review update")}
            </Button>
          </div>
        )}
      </div>

      {overview &&
        !pwa.installed &&
        pwa.online &&
        pwa.secureContext &&
        canOfferInstall &&
        user &&
        !demoMode &&
        !pwa.settingsOpen &&
        !updateOpen &&
        !pwa.notificationLink &&
        installInvitationAllowed && (
          <Suspense fallback={null}>
            <InstallInvitation
              key={`install-invitation:${user.id}`}
              userId={user.id}
              onAdd={async () => {
                if (pwa.canInstall) await pwa.install();
                else {
                  setSettingsView("app");
                  pwa.setSettingsOpen(true);
                }
              }}
            />
          </Suspense>
        )}

      {overview &&
        pwa.installed &&
        pwa.online &&
        user &&
        !demoMode &&
        !pwa.pushEnabled &&
        !notificationStatus &&
        notificationPermission !== "denied" &&
        !pwa.settingsOpen &&
        !updateOpen &&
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

      <Dialog open={updateOpen} onOpenChange={setUpdateOpen}>
        <DialogContent closeLabel={tr("Close")}>
          <DialogHeader>
            <DialogTitle>{tr("Update Aura")}</DialogTitle>
            <DialogDescription>
              {tr(
                "Save your work before updating. This tab will reload; unsaved changes will be lost.",
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap justify-end gap-3">
            <Button className="min-h-11" variant="outline" onClick={() => setUpdateOpen(false)}>
              {tr("Later")}
            </Button>
            <Button
              className="min-h-11"
              disabled={!pwa.online || !pwa.waiting}
              onClick={pwa.applyUpdate}
            >
              {tr("Update and reload")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(pwa.notificationLink)}
        onOpenChange={(open) => {
          if (!open) pwa.clearNotificationLink();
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
            <Button variant="outline" className="min-h-11" onClick={pwa.clearNotificationLink}>
              {tr("Later")}
            </Button>
            <Button
              className="min-h-11"
              onClick={() => {
                const url = new URL(pwa.notificationLink ?? "/portal", window.location.origin);
                const target: PortalLocation = Object.fromEntries(url.searchParams.entries());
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
