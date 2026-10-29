import { lazy, Suspense, useState } from "react";
import { Bell, ChevronLeft, ChevronRight, KeyRound, Smartphone, UserRound } from "lucide-react";
import { usePwa } from "@/context/PwaProvider";
import { useAuth } from "@/context/AuthProvider";
import { useLocale } from "@/i18n/LocaleProvider";
import { usePortalCatalog } from "@/i18n/use-portal-catalog";
import { translatePortal } from "@/i18n/portal-messages";
import { pushPublicKey, schedulePushTest } from "@/lib/web-push";
import { InstallGuide } from "./InstallGuide";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const AccountSettingsContent = lazy(() =>
  import("./AccountSettingsDialog").then((module) => ({ default: module.AccountSettingsContent })),
);

const ProfileSettingsContent = lazy(() =>
  import("./ProfileSettingsContent").then((module) => ({ default: module.ProfileSettingsContent })),
);

type SettingsView = "menu" | "app" | "account" | "profile";

export function PwaSettingsDialog({
  initialView,
  notificationStatus,
  busy,
  error,
  onError,
  onBusy,
  testQueued,
  onTestQueued,
  togglePush,
}: {
  initialView: SettingsView;
  notificationStatus: string | null;
  busy: boolean;
  error: string;
  onError: (message: string) => void;
  onBusy: (busy: boolean) => void;
  testQueued: boolean;
  onTestQueued: (queued: boolean) => void;
  togglePush: () => Promise<boolean>;
}) {
  const pwa = usePwa();
  const { user, demoMode } = useAuth();
  const { locale } = useLocale();
  usePortalCatalog(locale);
  const tr = (message: string) => translatePortal(locale, message);
  const notificationPermission = pwa.notificationPermission;
  const [settingsView, setSettingsView] = useState<SettingsView>(initialView);
  const setTestQueued = onTestQueued;
  const setBusy = onBusy;
  const setError = onError;
  const closeSettings = (open: boolean) => {
    pwa.setSettingsOpen(open);
    if (!open) setError("");
  };
  return (
    <Dialog open={pwa.settingsOpen} onOpenChange={closeSettings}>
      <DialogContent className="sm:max-w-lg" closeLabel={tr("Close")}>
        {settingsView === "profile" ? (
          <Suspense
            fallback={
              <DialogHeader>
                <DialogTitle>{tr("Profile")}</DialogTitle>
              </DialogHeader>
            }
          >
            <ProfileSettingsContent
              key={`profile-settings:${user?.id ?? "signed-out"}`}
              onBack={() => setSettingsView("menu")}
            />
          </Suspense>
        ) : settingsView === "account" ? (
          <Suspense
            fallback={
              <DialogHeader>
                <DialogTitle>{tr("Account settings")}</DialogTitle>
              </DialogHeader>
            }
          >
            <AccountSettingsContent
              key={`account-settings:${user?.id ?? "signed-out"}`}
              onOpenChange={closeSettings}
              onBack={() => setSettingsView("menu")}
            />
          </Suspense>
        ) : settingsView === "menu" ? (
          <>
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl">{tr("Settings")}</DialogTitle>
              <DialogDescription>{tr("Choose what you’d like to manage.")}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3">
              <button
                type="button"
                disabled={!user}
                onClick={() => setSettingsView("profile")}
                className="surface-hover flex min-h-20 items-center gap-4 rounded-2xl border border-slate-200 p-4 text-left hover:border-sky-200 hover:bg-sky-50/60 disabled:opacity-60"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                  <UserRound className="h-5 w-5" />
                </span>
                <span className="flex-1">
                  <span className="block font-semibold">{tr("Profile")}</span>
                  <span className="mt-1 block text-xs text-slate-600">
                    {tr(user ? "Your name and birth date" : "Sign in to manage your profile")}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={() => setSettingsView("app")}
                className="surface-hover flex min-h-20 items-center gap-4 rounded-2xl border border-slate-200 p-4 text-left hover:border-sky-200 hover:bg-sky-50/60"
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
                className="surface-hover flex min-h-20 items-center gap-4 rounded-2xl border border-slate-200 p-4 text-left hover:border-sky-200 hover:bg-sky-50/60 disabled:opacity-60"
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
                {tr("Receive alerts for your inbox.")}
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
  );
}
