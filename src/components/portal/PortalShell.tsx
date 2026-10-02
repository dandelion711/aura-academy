import { usePageEntrance } from "@/hooks/use-page-entrance";
import { useNavigationIndicator } from "@/hooks/use-navigation-indicator";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { NotificationBell, NotificationInbox } from "./NotificationCenter";
import { PortalRecordDetail } from "./MonthlyReports";
import { usePortalLocation } from "@/hooks/use-portal-location";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronDown,
  KeyRound,
  LogOut,
  Mail,
  Menu,
  Settings2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";
import auraUniversityLogo from "@/assets/aura-university-logo.png";
import { useAuth } from "@/context/AuthProvider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export type PortalNavItem = { id: string; label: string; icon: LucideIcon };

type PortalShellProps = {
  active: string;
  onNavigate: (id: string) => void;
  nav: PortalNavItem[];
  children: ReactNode;
  motionKey?: string;
};

function PortalNavigation({
  nav,
  active,
  onNavigate,
  motionEnabled = false,
}: Pick<PortalShellProps, "nav" | "active" | "onNavigate"> & { motionEnabled?: boolean }) {
  const { tr } = usePortalI18n();

  const navigation = useRef<HTMLElement>(null);
  useNavigationIndicator(navigation, motionEnabled);

  return (
    <nav
      ref={navigation}
      aria-label={tr("Portal navigation")}
      className={
        motionEnabled ? "portal-navigation relative isolate flex flex-col gap-1" : "space-y-1"
      }
    >
      {motionEnabled && (
        <span data-nav-indicator aria-hidden="true" className="portal-nav-indicator" />
      )}
      {nav.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={active === item.id ? "page" : undefined}
            onClick={() => onNavigate(item.id)}
            className={`portal-nav-item relative z-10 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
              active === item.id
                ? motionEnabled
                  ? "font-medium text-slate-900"
                  : "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:bg-white/50 hover:text-slate-900"
            }`}
          >
            <Icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} />
            <span className="min-w-0 flex-1 text-left">{tr(item.label)}</span>
            {active === item.id && <span aria-hidden="true" className="portal-nav-dot" />}
          </button>
        );
      })}
    </nav>
  );
}

function AccountSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { tr } = usePortalI18n();

  const { user, demoMode, changeCredentials } = useAuth();
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<"menu" | "email" | "password">("menu");

  const closeDialog = () => {
    setView("menu");
    onOpenChange(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setView("menu");
    onOpenChange(nextOpen);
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
      toast.success(tr("Email change requested"), {
        description: result.emailConfirmationRequired
          ? tr("Complete the confirmation email before using your new address to sign in.")
          : tr("Your new email address is ready to use."),
      });
    } catch (error) {
      toast.error(tr(error instanceof Error ? error.message : tr("Could not update your email")));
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
        tr(error instanceof Error ? error.message : tr("Could not update your password")),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent closeLabel={tr("Close")} className="rounded-[24px] sm:max-w-lg">
        {view === "menu" && (
          <>
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl font-normal">
                {" "}
                {tr("Account settings")}
              </DialogTitle>
              <DialogDescription>
                {tr("Choose which sign-in credential you want to change.")}
              </DialogDescription>
            </DialogHeader>
            <div className="mt-3 grid gap-3">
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
                <ChevronDown className="h-4 w-4 -rotate-90 text-slate-300" />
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
                <ChevronDown className="h-4 w-4 -rotate-90 text-slate-300" />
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
                {tr(
                  "Enter your new login email and confirm the change with your current password.",
                )}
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
                )}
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
      </DialogContent>
    </Dialog>
  );
}

export function PortalShell({ active, onNavigate, nav, children, motionKey }: PortalShellProps) {
  const { tr } = usePortalI18n();

  const { user, demoMode, signOut } = useAuth();
  const [accountSettingsOpen, setAccountSettingsOpen] = useState(false);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const { location } = usePortalLocation();
  const content = useRef<HTMLDivElement>(null);
  const student = user?.role === "student";
  const viewKey = [
    active,
    location.report,
    location.lesson,
    location.announcement,
    location.cohort,
    motionKey,
  ].join(":");
  usePageEntrance(content, viewKey);
  const activeLabel = tr(nav.find((item) => item.id === active)?.label ?? "Overview");

  return (
    <div
      className={`portal-surface learning-workspace min-h-screen text-slate-800 ${student ? "student-workspace" : "staff-workspace"}`}
    >
      <a href="#portal-content" className="portal-skip-link">
        {tr("Skip to content")}
      </a>
      <aside className="portal-sidebar fixed inset-y-0 left-0 z-30 hidden w-[248px] px-5 py-6 lg:flex lg:flex-col">
        <Link to="/" className="portal-brand flex items-center px-2 py-1">
          <img src={auraUniversityLogo} alt="Aura" className="h-auto w-36" />
        </Link>

        <p className="mt-4 px-3 text-xs font-medium text-slate-500">{tr("Learning center")}</p>

        <div className="mt-8 min-h-0 flex-1 overflow-y-auto pb-6">
          <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600">
            {tr("Workspace")}
          </p>
          <PortalNavigation nav={nav} active={active} onNavigate={onNavigate} motionEnabled />
        </div>

        <div className="portal-sidebar-tools">
          <Link
            to="/certificates"
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-500 hover:bg-white/50 hover:text-slate-900"
          >
            <CheckCircle2 className="h-[18px] w-[18px]" strokeWidth={1.8} />
            {tr("Certificate portal")}
          </Link>

          <button
            type="button"
            onClick={() => setAccountSettingsOpen(true)}
            className="mb-3 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-500 transition-colors hover:bg-white/60 hover:text-slate-900"
          >
            <Settings2 className="h-[18px] w-[18px]" strokeWidth={1.8} /> {tr("Account settings")}
          </button>
        </div>

        <div className="portal-profile rounded-2xl p-3">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d7e9f4] text-xs font-semibold text-[#315e7d]">
              {user?.initials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-800">{user?.name}</p>
              <p className="truncate text-[11px] capitalize text-slate-600">{tr(user?.role)}</p>
            </div>
          </div>
        </div>
      </aside>

      <div className="lg:pl-[248px]">
        <header className="portal-toolbar sticky top-0 z-20 px-4 py-3 sm:px-7 lg:px-10">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 sm:gap-4">
            <div className="flex min-w-0 items-center gap-2 lg:hidden">
              <Sheet open={mobileNavigationOpen} onOpenChange={setMobileNavigationOpen}>
                <SheetTrigger asChild>
                  <Button
                    aria-label={tr("Portal navigation")}
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 shrink-0 rounded-xl"
                  >
                    <Menu className="h-5 w-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent
                  closeLabel={tr("Close")}
                  side="left"
                  className="w-[280px] border-white/60 bg-[#eef4f5]/95 p-6"
                >
                  <SheetHeader className="sr-only">
                    <SheetTitle>{tr("Portal navigation")}</SheetTitle>
                  </SheetHeader>
                  <Link to="/" className="mb-9 flex items-center py-1">
                    <img src={auraUniversityLogo} alt="Aura" className="h-auto w-36" />
                  </Link>
                  <PortalNavigation
                    nav={nav}
                    motionEnabled
                    active={active}
                    onNavigate={(id) => {
                      setMobileNavigationOpen(false);
                      onNavigate(id);
                    }}
                  />
                  <Link
                    to="/certificates"
                    onClick={() => setMobileNavigationOpen(false)}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-500 hover:bg-white/50 hover:text-slate-900"
                  >
                    <CheckCircle2 className="h-[18px] w-[18px]" strokeWidth={1.8} />
                    {tr("Certificate portal")}
                  </Link>
                </SheetContent>
              </Sheet>
              <span className="truncate text-sm font-semibold text-slate-800">{activeLabel}</span>
            </div>

            <div className="hidden min-w-0 items-center gap-3 text-sm lg:flex">
              <span className="text-slate-500">{tr("Learning center")}</span>
              <ChevronDown aria-hidden="true" className="h-3 w-3 -rotate-90 text-slate-400" />
              <span className="truncate font-medium text-slate-800">{activeLabel}</span>
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
              {demoMode && (
                <span className="hidden rounded-full bg-amber-100/80 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-700 sm:inline">
                  {tr("Preview data")}
                </span>
              )}
              {(user?.role === "student" || user?.role === "teacher") && <LanguageSwitcher />}
              <NotificationBell />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    aria-label={tr("Your account")}
                    className="portal-account flex min-h-11 items-center gap-2 rounded-xl p-1.5 pr-2 text-left"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#17324b] text-[11px] font-semibold text-white">
                      {user?.initials}
                    </span>
                    <ChevronDown className="hidden h-3.5 w-3.5 text-slate-600 sm:block" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 rounded-xl">
                  <DropdownMenuLabel>
                    <span className="block text-sm">{user?.name}</span>
                    <span className="block truncate text-xs font-normal text-muted-foreground">
                      {user?.email}
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setAccountSettingsOpen(true)} className="gap-2">
                    <Settings2 className="h-4 w-4" /> {tr("Account settings")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => void signOut()} className="gap-2">
                    <LogOut className="h-4 w-4" /> {tr("Sign out")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        <main
          id="portal-content"
          tabIndex={-1}
          className="portal-main mx-auto max-w-[1440px] px-4 pb-14 pt-7 sm:px-7 lg:px-10 lg:pt-9"
        >
          {active !== "overview" && (
            <button
              type="button"
              onClick={() => onNavigate("overview")}
              className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/70 bg-white/50 px-4 py-2 text-xs font-medium text-slate-600 shadow-sm backdrop-blur transition-colors hover:bg-white hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> {tr("Back to overview")}
            </button>
          )}
          <div ref={content}>
            <div data-motion-content>
              {active === "notifications" ? (
                <NotificationInbox />
              ) : location.report || location.lesson || location.announcement ? (
                <PortalRecordDetail />
              ) : (
                children
              )}
            </div>
          </div>
        </main>
      </div>
      <AccountSettingsDialog open={accountSettingsOpen} onOpenChange={setAccountSettingsOpen} />
    </div>
  );
}
