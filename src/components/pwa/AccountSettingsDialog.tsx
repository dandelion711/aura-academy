import { useState, type FormEvent } from "react";
import { ChevronDown, ChevronLeft, KeyRound, Mail } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthProvider";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { portalErrorPresentation } from "@/i18n/portal-messages";

export function AccountSettingsContent({
  onOpenChange,
  onBack,
}: {
  onOpenChange: (open: boolean) => void;
  onBack: () => void;
}) {
  const { tr, locale } = usePortalI18n();

  const { user, demoMode, changeCredentials } = useAuth();
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<"menu" | "email" | "password">("menu");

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
              className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-sky-200 hover:bg-sky-50/60"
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
              className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-sky-200 hover:bg-sky-50/60"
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
