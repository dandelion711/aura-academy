import { useEffect, useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Bell, ChevronLeft, ChevronRight, KeyRound, Smartphone, WifiOff } from "lucide-react";
import { usePwa } from "@/context/PwaProvider";
import { useAuth } from "@/context/AuthProvider";
import { useI18n } from "@/i18n/I18nProvider";
import { translatePortal } from "@/i18n/portal-messages";
import { disablePush, enablePush, pushPublicKey, schedulePushTest } from "@/lib/web-push";
import { AccountSettingsContent } from "./AccountSettingsDialog";
import { InstallGuide } from "./InstallGuide";
import { NotificationInvitation } from "./NotificationInvitation";
import { InstallInvitation } from "./InstallInvitation";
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
  const closeSettings = (open: boolean) => {
    pwa.setSettingsOpen(open);
    if (!open) {
      setSettingsView("menu");
      setError("");
    }
  };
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
  }, [user?.id]);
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
        !pwa.notificationLink && (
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
        !pwa.notificationLink && (
          <NotificationInvitation
            key={`notification-invitation:${user.id}`}
            userId={user.id}
            busy={busy}
            error={error}
            onAccept={togglePush}
          />
        )}

      <Dialog open={pwa.settingsOpen} onOpenChange={closeSettings}>
        <DialogContent className="sm:max-w-lg" closeLabel={tr("Close")}>
          {settingsView === "account" ? (
            <AccountSettingsContent
              key={`account-settings:${user?.id ?? "signed-out"}`}
              onOpenChange={closeSettings}
              onBack={() => setSettingsView("menu")}
            />
          ) : settingsView === "menu" ? (
            <>
              <DialogHeader>
                <DialogTitle className="font-serif text-2xl">{tr("Settings")}</DialogTitle>
                <DialogDescription>{tr("Choose what you’d like to manage.")}</DialogDescription>
              </DialogHeader>
              <div className="grid gap-3">
                <button
                  type="button"
                  onClick={() => setSettingsView("app")}
                  className="flex min-h-20 items-center gap-4 rounded-2xl border border-slate-200 p-4 text-left transition-colors hover:border-sky-200 hover:bg-sky-50/60"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
                    <Smartphone className="h-5 w-5" />
                  </span>
                  <span className="flex-1">
                    <span className="block font-semibold">{tr("App settings")}</span>
                    <span className="mt-1 block text-xs text-slate-600">
                      {tr("Installation and notifications on this device")}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
                <button
                  type="button"
                  disabled={!user}
                  onClick={() => setSettingsView("account")}
                  className="flex min-h-20 items-center gap-4 rounded-2xl border border-slate-200 p-4 text-left transition-colors hover:border-sky-200 hover:bg-sky-50/60 disabled:opacity-60"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
                    <KeyRound className="h-5 w-5" />
                  </span>
                  <span className="flex-1">
                    <span className="block font-semibold">{tr("Account settings")}</span>
                    <span className="mt-1 block text-xs text-slate-600">
                      {tr(user ? "Your email and password" : "Sign in to manage your account")}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setSettingsView("menu");
                  setError("");
                }}
                className="inline-flex min-h-11 w-fit items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
              >
                <ChevronLeft className="h-4 w-4" /> {tr("Settings")}
              </button>
              <DialogHeader>
                <DialogTitle>{tr("App settings")}</DialogTitle>
                <DialogDescription>
                  {tr(
                    "Keep your learning center close, with quick access and optional notifications.",
                  )}
                </DialogDescription>
              </DialogHeader>
              <InstallGuide />
              <section className="space-y-3">
                <h2 className="flex items-center gap-2 font-semibold">
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {tr("Device notifications")}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {tr(
                    "Receive alerts for your inbox. Private details stay inside the learning center.",
                  )}
                </p>
                {notificationPermission === "granted" && (
                  <p className="text-sm text-emerald-800">
                    {tr("Notification permission is allowed on this device.")}
                  </p>
                )}
                {notificationStatus ? (
                  <p className="text-sm" role="status">
                    {tr(notificationStatus)}
                  </p>
                ) : !user || demoMode ? (
                  <p className="text-sm">
                    {tr("Sign in with your school account to enable notifications.")}
                  </p>
                ) : notificationPermission === "denied" ? (
                  <p className="text-sm">
                    {tr("Allow notifications in your browser or device settings.")}
                  </p>
                ) : !pushPublicKey && !pwa.pushEnabled ? (
                  <p className="text-sm">
                    {tr(
                      "Device notifications are not configured by your school yet. Your in-app inbox remains available.",
                    )}
                  </p>
                ) : (
                  <Button
                    className="min-h-11"
                    variant={pwa.pushEnabled ? "outline" : "default"}
                    disabled={busy || (!pwa.online && !pwa.pushEnabled)}
                    onClick={() => void togglePush()}
                  >
                    {tr(
                      busy
                        ? "Saving…"
                        : pwa.pushEnabled
                          ? "Disable on this device"
                          : "Enable on this device",
                    )}
                  </Button>
                )}
                {pwa.pushEnabled && user?.role === "teacher" && !demoMode && (
                  <div className="space-y-2">
                    <Button
                      variant="outline"
                      className="min-h-11"
                      disabled={busy || testQueued || !pwa.online}
                      onClick={async () => {
                        if (!pwa.registration) return;
                        setBusy(true);
                        setError("");
                        try {
                          await schedulePushTest(pwa.registration);
                          setTestQueued(true);
                        } catch (caught) {
                          setError(
                            caught instanceof Error
                              ? caught.message
                              : "The test could not be scheduled. Wait a minute and try again.",
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      {tr(testQueued ? "Test notification scheduled" : "Test push in 20 seconds")}
                    </Button>
                    {testQueued && (
                      <p role="status" className="text-sm text-muted-foreground">
                        {tr(
                          "A test notification will be sent in 20 seconds. Minimize Aura to check background delivery.",
                        )}
                      </p>
                    )}
                  </div>
                )}
                {error && (
                  <p role="alert" className="text-sm text-red-700">
                    {tr(error)}
                  </p>
                )}
              </section>
            </>
          )}
        </DialogContent>
      </Dialog>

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
