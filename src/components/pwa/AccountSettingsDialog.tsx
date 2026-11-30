import { useEffect, useState, type FormEvent } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, KeyRound, Mail } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthProvider";
import { usePortalAppearance } from "@/hooks/use-portal-appearance";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GlassButton, GlassInput } from "@/components/ui/portal-glass";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { portalErrorPresentation } from "@/i18n/portal-messages";

export function AccountSettingsContent({
  onOpenChange,
  onBack,
  glassModal,
  onTitleChange,
}: {
  onOpenChange: (open: boolean) => void;
  onBack: () => void;
  glassModal?: boolean;
  onTitleChange?: (title: string) => void;
}) {
  const { tr, locale } = usePortalI18n();

  const { user, demoMode, changeCredentials } = useAuth();
  const appearance = usePortalAppearance();
  const studentGlass = glassModal ?? (user?.role === "student" && appearance === "glass");
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<"menu" | "email" | "password">("menu");

  useEffect(() => {
    if (!onTitleChange) return;
    onTitleChange(
      view === "email"
        ? tr("Change email")
        : view === "password"
          ? tr("Change password")
          : tr("Account settings"),
    );
  }, [onTitleChange, tr, view]);

  const closeDialog = () => {
    setView("menu");
    onOpenChange(false);
  };

  const submitEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    setSaving(true);
    try {
      const result = await changeCredentials({
        email: String(form.get("email") ?? ""),
        currentPassword: String(form.get("currentPassword") ?? ""),
      });
      formElement.reset();
      closeDialog();
      toast.success(
        tr(
          result.emailConfirmationRequired
            ? "Confirm your new email address"
            : "Email address changed",
        ),
        {
          description: result.emailConfirmationRequired
            ? tr("Complete the confirmation email before using your new address to sign in.")
            : tr("Your new email address is ready to use."),
        },
      );
    } catch (error) {
      toast.error(
        portalErrorPresentation(
          locale,
          error instanceof Error ? error.message : "",
          "Could not update your email",
        ).message,
      );
    } finally {
      setSaving(false);
    }
  };

  const submitPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const newPassword = String(form.get("newPassword") ?? "");
    const confirmPassword = String(form.get("confirmPassword") ?? "");
    if (newPassword !== confirmPassword) {
      toast.error(tr("New passwords do not match."));
      return;
    }

    setSaving(true);
    try {
      await changeCredentials({
        email: user?.email ?? "",
        currentPassword: String(form.get("currentPassword") ?? ""),
        newPassword,
      });
      formElement.reset();
      closeDialog();
      toast.success(tr("Password updated"), {
        description: tr("Your new password is ready to use."),
      });
    } catch (error) {
      toast.error(
        portalErrorPresentation(
          locale,
          error instanceof Error ? error.message : "",
          "Could not update your password",
        ).message,
      );
    } finally {
      setSaving(false);
    }
  };

  if (studentGlass) {
    return (
      <div className="space-y-4">
        {view === "menu" && (
          <>
            <GlassButton
              type="button"
              size="sm"
              className="aura-overlay-back"
              icon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
              onClick={onBack}
            >
              {tr("Settings")}
            </GlassButton>
            <p className="aura-overlay-description">
              {tr("Choose which sign-in credential you want to change.")}
            </p>
            <div className="aura-settings-group">
              <button type="button" onClick={() => setView("email")} className="aura-settings-row">
                <span className="aura-settings-icon aura-settings-icon-sky" aria-hidden="true">
                  <Mail className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="aura-settings-row-title block">{tr("Change email")}</span>
                  <span className="aura-settings-row-sub mt-0.5 block truncate">
                    {tr("Current login:")} {user?.email}
                  </span>
                </span>
                <ChevronRight
                  className="aura-settings-chevron h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={() => setView("password")}
                className="aura-settings-row"
              >
                <span className="aura-settings-icon aura-settings-icon-violet" aria-hidden="true">
                  <KeyRound className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="aura-settings-row-title block">{tr("Change password")}</span>
                  <span className="aura-settings-row-sub mt-0.5 block">
                    {tr("Replace your current sign-in password")}
                  </span>
                </span>
                <ChevronRight
                  className="aura-settings-chevron h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
              </button>
            </div>
          </>
        )}

        {view === "email" && (
          <>
            <GlassButton
              type="button"
              size="sm"
              className="aura-overlay-back"
              icon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
              disabled={saving}
              onClick={() => setView("menu")}
            >
              {tr("Account settings")}
            </GlassButton>
            <p className="aura-overlay-description">
              {tr("Enter your new login email and confirm the change with your current password.")}
            </p>
            <form onSubmit={submitEmail} className="grid gap-4">
              <div className="space-y-2">
                <Label htmlFor="account-email" className="aura-overlay-label">
                  {tr("New email address")}
                </Label>
                <GlassInput
                  id="account-email"
                  key={user?.email}
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  defaultValue={user?.email ?? ""}
                  disabled={saving || demoMode}
                  size="lg"
                  className="aura-overlay-input"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email-current-password" className="aura-overlay-label">
                  {tr("Current password")}
                </Label>
                <GlassInput
                  id="email-current-password"
                  name="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  required
                  disabled={saving || demoMode}
                  size="lg"
                  className="aura-overlay-input"
                />
              </div>
              <p className="aura-overlay-hint">
                {tr(
                  "Supabase may email you a confirmation link. Your original login remains saved in your protected account record.",
                )}
              </p>
              <GlassButton
                type="submit"
                variant="filled"
                size="lg"
                loading={saving}
                disabled={saving || demoMode}
                icon={<Mail className="h-4 w-4" aria-hidden="true" />}
                className="mt-1 w-full justify-center"
              >
                {demoMode
                  ? tr("Unavailable in preview")
                  : saving
                    ? tr("Saving…")
                    : tr("Change email")}
              </GlassButton>
            </form>
          </>
        )}

        {view === "password" && (
          <>
            <GlassButton
              type="button"
              size="sm"
              className="aura-overlay-back"
              icon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
              disabled={saving}
              onClick={() => setView("menu")}
            >
              {tr("Account settings")}
            </GlassButton>
            <p className="aura-overlay-description">
              {tr(
                "Confirm your current password, then choose a new one with at least 8 characters.",
              )}{" "}
              {tr("Use a unique password that you don't use on other websites.")}
            </p>
            <form onSubmit={submitPassword} className="grid gap-4">
              <div className="space-y-2">
                <Label htmlFor="password-current-password" className="aura-overlay-label">
                  {tr("Current password")}
                </Label>
                <GlassInput
                  id="password-current-password"
                  name="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  required
                  disabled={saving || demoMode}
                  size="lg"
                  className="aura-overlay-input"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="new-password" className="aura-overlay-label">
                    {tr("New password")}
                  </Label>
                  <GlassInput
                    id="new-password"
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    placeholder={tr("At least 8 characters")}
                    disabled={saving || demoMode}
                    size="lg"
                    className="aura-overlay-input"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm-password" className="aura-overlay-label">
                    {tr("Confirm password")}
                  </Label>
                  <GlassInput
                    id="confirm-password"
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    placeholder={tr("Repeat new password")}
                    disabled={saving || demoMode}
                    size="lg"
                    className="aura-overlay-input"
                  />
                </div>
              </div>
              <p className="aura-overlay-hint">
                {tr(
                  "Passwords are handled only by Supabase Auth and are never saved in portal profile data.",
                )}
              </p>
              <GlassButton
                type="submit"
                variant="filled"
                size="lg"
                loading={saving}
                disabled={saving || demoMode}
                icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
                className="mt-1 w-full justify-center"
              >
                {demoMode
                  ? tr("Unavailable in preview")
                  : saving
                    ? tr("Saving…")
                    : tr("Change password")}
              </GlassButton>
            </form>
          </>
        )}
      </div>
    );
  }

  return (
    <>
      {view === "menu" && (
        <>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-11 w-fit items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
          >
            <ChevronLeft className="h-4 w-4" /> {tr("Settings")}
          </button>
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl font-normal">
              {" "}
              {tr("Account settings")}
            </DialogTitle>
            <DialogDescription>
              {tr("Choose which sign-in credential you want to change.")}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-3 grid grid-cols-1 gap-3">
            <button
              type="button"
              onClick={() => setView("email")}
              className="surface-hover flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-sky-200 hover:bg-sky-50/60"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
                <Mail className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-800">
                  {tr("Change email")}
                </span>
                <span className="mt-1 block truncate text-xs text-slate-600">
                  {tr("Current login:")} {user?.email}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 -rotate-90 text-slate-300" />
            </button>
            <button
              type="button"
              onClick={() => setView("password")}
              className="surface-hover flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-sky-200 hover:bg-sky-50/60"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
                <KeyRound className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-800">
                  {tr("Change password")}
                </span>
                <span className="mt-1 block text-xs text-slate-600">
                  {tr("Replace your current sign-in password")}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 -rotate-90 text-slate-300" />
            </button>
          </div>
        </>
      )}

      {view === "email" && (
        <>
          <button
            type="button"
            onClick={() => setView("menu")}
            className="mb-1 inline-flex w-fit items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ChevronLeft className="h-4 w-4" /> {tr("Account settings")}
          </button>
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl font-normal">
              {tr("Change email")}
            </DialogTitle>
            <DialogDescription>
              {tr("Enter your new login email and confirm the change with your current password.")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitEmail} className="mt-3 grid gap-4">
            <div className="space-y-2">
              <Label htmlFor="account-email">{tr("New email address")}</Label>
              <Input
                id="account-email"
                key={user?.email}
                name="email"
                type="email"
                autoComplete="email"
                required
                defaultValue={user?.email}
                className="h-11 rounded-xl border-slate-200 bg-white shadow-none"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email-current-password">{tr("Current password")}</Label>
              <Input
                id="email-current-password"
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                required
                className="h-11 rounded-xl border-slate-200 bg-white shadow-none"
              />
            </div>
            <p className="text-[11px] leading-relaxed text-slate-600">
              {tr(
                "Supabase may email you a confirmation link. Your original login remains saved in your protected account record.",
              )}
            </p>
            <Button disabled={saving || demoMode} className="mt-1 h-11 rounded-xl bg-[#173c5a]">
              <Mail className="mr-1 h-4 w-4" />
              {demoMode
                ? tr("Unavailable in preview")
                : saving
                  ? tr("Saving…")
                  : tr("Change email")}
            </Button>
          </form>
        </>
      )}

      {view === "password" && (
        <>
          <button
            type="button"
            onClick={() => setView("menu")}
            className="mb-1 inline-flex w-fit items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ChevronLeft className="h-4 w-4" /> {tr("Account settings")}
          </button>
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl font-normal">
              {tr("Change password")}
            </DialogTitle>
            <DialogDescription>
              {tr(
                "Confirm your current password, then choose a new one with at least 8 characters.",
              )}{" "}
              {tr("Use a unique password that you don't use on other websites.")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitPassword} className="mt-3 grid gap-4">
            <div className="space-y-2">
              <Label htmlFor="password-current-password">{tr("Current password")}</Label>
              <Input
                id="password-current-password"
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                required
                className="h-11 rounded-xl border-slate-200 bg-white shadow-none"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="new-password">{tr("New password")}</Label>
                <Input
                  id="new-password"
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  placeholder={tr("At least 8 characters")}
                  className="h-11 rounded-xl border-slate-200 bg-white shadow-none"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password">{tr("Confirm password")}</Label>
                <Input
                  id="confirm-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  placeholder={tr("Repeat new password")}
                  className="h-11 rounded-xl border-slate-200 bg-white shadow-none"
                />
              </div>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-600">
              {tr(
                "Passwords are handled only by Supabase Auth and are never saved in portal profile data.",
              )}
            </p>
            <Button disabled={saving || demoMode} className="mt-1 h-11 rounded-xl bg-[#173c5a]">
              <KeyRound className="mr-1 h-4 w-4" />
              {demoMode
                ? tr("Unavailable in preview")
                : saving
                  ? tr("Saving…")
                  : tr("Change password")}
            </Button>
          </form>
        </>
      )}
    </>
  );
}
