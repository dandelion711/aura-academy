import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import {
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Smartphone,
  UserRound,
} from "lucide-react";
import { usePwa } from "@/context/PwaProvider";
import { useAuth } from "@/context/AuthProvider";
import { usePortalAppearance } from "@/hooks/use-portal-appearance";
import { useLocale } from "@/i18n/LocaleProvider";
import { usePortalCatalog } from "@/i18n/use-portal-catalog";
import { translatePortal } from "@/i18n/portal-messages";
import { pushPublicKey, schedulePushTest } from "@/lib/web-push";
import { InstallGuide } from "./InstallGuide";
import { Button } from "@/components/ui/button";
import { GlassButton, GlassModal, GlassSpinner, GlassSwitch } from "@/components/ui/portal-glass";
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
  const appearance = usePortalAppearance();
  const portalGlass = Boolean(user) && appearance === "glass";
  const { locale } = useLocale();
  usePortalCatalog(locale);
  const tr = (message: string) => translatePortal(locale, message);
  const notificationPermission = pwa.notificationPermission;
  const [settingsView, setSettingsView] = useState<SettingsView>(initialView);
  const [accountView, setAccountView] = useState<"menu" | "email" | "password">("menu");
  const [submitting, setSubmitting] = useState(false);
  const pushSwitchId = useId();
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const setTestQueued = onTestQueued;
  const setBusy = onBusy;
  const setError = onError;
  const closeSettings = (open: boolean) => {
    pwa.setSettingsOpen(open);
    if (!open) {
      setAccountView("menu");
      setSubmitting(false);
      setError("");
    }
  };

  useEffect(() => {
    if (!portalGlass) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      const target = previousFocusRef.current;
      if (target && target.isConnected && document.activeElement === document.body) {
        target.focus({ preventScroll: true });
      }
    };
  }, [portalGlass]);

  if (portalGlass) {
    const modalTitle =
      settingsView === "profile"
        ? tr("Profile")
        : settingsView === "account"
          ? accountView === "email"
            ? tr("Change email")
            : accountView === "password"
              ? tr("Change password")
              : tr("Account settings")
          : settingsView === "app"
            ? tr("App settings")
            : tr("Settings");
    const backAction =
      settingsView === "account" && accountView !== "menu"
        ? {
            label: tr("Account settings"),
            onClick: () => setAccountView("menu"),
          }
        : settingsView !== "menu"
          ? {
              label: tr("Settings"),
              onClick: () => {
                setAccountView("menu");
                setSettingsView("menu");
                setError("");
              },
            }
          : null;
    const formConfirm =
      settingsView === "profile"
        ? {
            formId: "profile-settings-form",
            label: tr(demoMode ? "Unavailable in preview" : "Save profile"),
          }
        : settingsView === "account" && accountView === "email"
          ? {
              formId: "account-email-form",
              label: tr(demoMode ? "Unavailable in preview" : "Change email"),
            }
          : settingsView === "account" && accountView === "password"
            ? {
                formId: "account-password-form",
                label: tr(demoMode ? "Unavailable in preview" : "Change password"),
              }
            : null;
    const unavailableReason = notificationStatus
      ? tr(notificationStatus)
      : !user || demoMode
        ? tr("Sign in with your school account to enable notifications.")
        : notificationPermission === "denied"
          ? tr("Allow notifications in your browser or device settings.")
          : !pushPublicKey && !pwa.pushEnabled
            ? tr(
                "Device notifications are not configured by your school yet. Your in-app inbox remains available.",
              )
            : null;
    const pushSwitchDisabled =
      Boolean(unavailableReason) || busy || (!pwa.online && !pwa.pushEnabled);
    const pushStatusText =
      unavailableReason ??
      tr(busy ? "Saving…" : pwa.pushEnabled ? "Disable on this device" : "Enable on this device");

    return (
      <GlassModal
        open={pwa.settingsOpen}
        onOpenChange={closeSettings}
        role="dialog"
        size="lg"
        className="aura-glass-overlay-modal aura-settings-modal"
      >
        <GlassModal.Header>
          {backAction && (
            <GlassButton
              type="button"
              size="lg"
              className="aura-modal-back"
              icon={<ChevronLeft className="h-5 w-5" aria-hidden="true" />}
              aria-label={backAction.label}
              disabled={submitting}
              onClick={backAction.onClick}
            />
          )}
          <GlassModal.Title>{modalTitle}</GlassModal.Title>
          {formConfirm ? (
            <GlassModal.Action>
              <GlassButton
                type="submit"
                form={formConfirm.formId}
                variant="filled"
                size="lg"
                className="aura-modal-confirm"
                icon={<Check className="h-5 w-5" aria-hidden="true" />}
                loading={submitting}
                disabled={submitting || demoMode}
                aria-label={formConfirm.label}
              />
            </GlassModal.Action>
          ) : (
            <GlassModal.Close aria-label={tr("Close")} data-side="far" />
          )}
        </GlassModal.Header>
        <GlassModal.Body className="aura-overlay-body">
          {settingsView === "profile" ? (
            <Suspense
              fallback={
                <div className="aura-overlay-loading" role="status">
                  <GlassSpinner size="md" aria-hidden="true" />
                  <span>{tr("Loading…")}</span>
                </div>
              }
            >
              <ProfileSettingsContent
                key={`profile-settings:${user?.id ?? "signed-out"}`}
                glassModal
                formId="profile-settings-form"
                onSavingChange={setSubmitting}
                onBack={() => setSettingsView("menu")}
              />
            </Suspense>
          ) : settingsView === "account" ? (
            <Suspense
              fallback={
                <div className="aura-overlay-loading" role="status">
                  <GlassSpinner size="md" aria-hidden="true" />
                  <span>{tr("Loading…")}</span>
                </div>
              }
            >
              <AccountSettingsContent
                key={`account-settings:${user?.id ?? "signed-out"}`}
                glassModal
                view={accountView}
                onViewChange={setAccountView}
                onSavingChange={setSubmitting}
                onOpenChange={closeSettings}
                onBack={() => {
                  setAccountView("menu");
                  setSettingsView("menu");
                }}
              />
            </Suspense>
          ) : settingsView === "menu" ? (
            <>
              <p className="aura-overlay-description">{tr("Choose what you’d like to manage.")}</p>
              <div className="aura-settings-group">
                <button
                  type="button"
                  disabled={!user}
                  onClick={() => setSettingsView("profile")}
                  className="aura-settings-row"
                >
                  <span
                    className="aura-settings-icon aura-settings-icon-emerald"
                    aria-hidden="true"
                  >
                    <UserRound className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="aura-settings-row-title block">{tr("Profile")}</span>
                    <span className="aura-settings-row-sub mt-0.5 block">
                      {tr(user ? "Your name and birth date" : "Sign in to manage your profile")}
                    </span>
                  </span>
                  <ChevronRight
                    className="aura-settings-chevron h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsView("app")}
                  className="aura-settings-row"
                >
                  <span className="aura-settings-icon aura-settings-icon-sky" aria-hidden="true">
                    <Smartphone className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="aura-settings-row-title block">{tr("App settings")}</span>
                    <span className="aura-settings-row-sub mt-0.5 block">
                      {tr("Installation and notifications on this device")}
                    </span>
                  </span>
                  <ChevronRight
                    className="aura-settings-chevron h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  disabled={!user}
                  onClick={() => {
                    setAccountView("menu");
                    setSettingsView("account");
                  }}
                  className="aura-settings-row"
                >
                  <span className="aura-settings-icon aura-settings-icon-violet" aria-hidden="true">
                    <KeyRound className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="aura-settings-row-title block">{tr("Account settings")}</span>
                    <span className="aura-settings-row-sub mt-0.5 block">
                      {tr(user ? "Your email and password" : "Sign in to manage your account")}
                    </span>
                  </span>
                  <ChevronRight
                    className="aura-settings-chevron h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-4">
              <p className="aura-overlay-description">
                {tr(
                  "Keep your learning center close, with quick access and optional notifications.",
                )}
              </p>
              <div className="aura-settings-install-guide">
                <InstallGuide />
              </div>
              <section className="space-y-3">
                <div className="aura-settings-switch-card">
                  <div className="min-w-0 flex-1">
                    <label
                      id={`${pushSwitchId}-label`}
                      htmlFor={pushSwitchId}
                      className="flex cursor-pointer items-center gap-2 text-sm font-semibold"
                    >
                      <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{tr("Device notifications")}</span>
                    </label>
                    <p className="aura-overlay-muted mt-1 text-xs leading-5">
                      {tr("Receive alerts for your inbox.")}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    {busy && <GlassSpinner size="sm" aria-hidden="true" />}
                    <GlassSwitch
                      id={pushSwitchId}
                      checked={pwa.pushEnabled}
                      disabled={pushSwitchDisabled}
                      aria-labelledby={`${pushSwitchId}-label`}
                      aria-describedby={`${pushSwitchId}-status`}
                      aria-busy={busy || undefined}
                      onCheckedChange={() => {
                        if (!pushSwitchDisabled) void togglePush();
                      }}
                    />
                  </div>
                </div>
                {notificationPermission === "granted" && (
                  <p className="aura-overlay-success text-sm">
                    {tr("Notification permission is allowed on this device.")}
                  </p>
                )}
                <p
                  id={`${pushSwitchId}-status`}
                  className="aura-overlay-muted text-sm leading-5"
                  role="status"
                >
                  {pushStatusText}
                </p>
                {pwa.pushEnabled &&
                  (user?.role === "teacher" || user?.role === "admin") &&
                  !demoMode && (
                    <div className="space-y-2">
                      <GlassButton
                        type="button"
                        size="md"
                        loading={busy}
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
                      </GlassButton>
                      {testQueued && (
                        <p role="status" className="aura-overlay-muted text-sm leading-5">
                          {tr(
                            "A test notification will be sent in 20 seconds. Minimize Aura to check background delivery.",
                          )}
                        </p>
                      )}
                    </div>
                  )}
                {error && (
                  <p role="alert" className="aura-overlay-error">
                    {tr(error)}
                  </p>
                )}
              </section>
            </div>
          )}
        </GlassModal.Body>
      </GlassModal>
    );
  }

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
              {pwa.pushEnabled &&
                (user?.role === "teacher" || user?.role === "admin") &&
                !demoMode && (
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
