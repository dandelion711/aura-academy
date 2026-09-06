import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Bell,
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
};

function PortalNavigation({
  nav,
  active,
  onNavigate,
}: Pick<PortalShellProps, "nav" | "active" | "onNavigate">) {
  return (
    <nav className="space-y-1">
      {nav.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
              active === item.id
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:bg-white/50 hover:text-slate-900"
            }`}
          >
            <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
            {item.label}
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
      toast.success("Email change requested", {
        description: result.emailConfirmationRequired
          ? "Complete the confirmation email before using your new address to sign in."
          : "Your new email address is ready to use.",
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update your email");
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
      toast.error("New passwords do not match.");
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
      toast.success("Password updated", {
        description: "Your new password is ready to use.",
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update your password");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="rounded-[24px] sm:max-w-lg">
        {view === "menu" && (
          <>
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl font-normal">
                Account settings
              </DialogTitle>
              <DialogDescription>
                Choose which sign-in credential you want to change.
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
                  <span className="block text-sm font-semibold text-slate-800">Change email</span>
                  <span className="mt-1 block truncate text-xs text-slate-400">
                    Current login: {user?.email}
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
                    Change password
                  </span>
                  <span className="mt-1 block text-xs text-slate-400">
                    Replace your current sign-in password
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
              <ChevronLeft className="h-4 w-4" /> Account settings
            </button>
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl font-normal">Change email</DialogTitle>
              <DialogDescription>
                Enter your new login email and confirm the change with your current password.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={submitEmail} className="mt-3 grid gap-4">
              <div className="space-y-2">
                <Label htmlFor="account-email">New email address</Label>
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
                <Label htmlFor="email-current-password">Current password</Label>
                <Input
                  id="email-current-password"
                  name="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  required
                  className="h-11 rounded-xl border-slate-200 bg-white shadow-none"
                />
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">
                Supabase may email you a confirmation link. Your original login remains saved in
                your protected account record.
              </p>
              <Button disabled={saving || demoMode} className="mt-1 h-11 rounded-xl bg-[#173c5a]">
                <Mail className="mr-1 h-4 w-4" />
                {demoMode ? "Unavailable in preview" : saving ? "Saving…" : "Change email"}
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
              <ChevronLeft className="h-4 w-4" /> Account settings
            </button>
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl font-normal">Change password</DialogTitle>
              <DialogDescription>
                Confirm your current password, then choose a new one with at least 8 characters.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={submitPassword} className="mt-3 grid gap-4">
              <div className="space-y-2">
                <Label htmlFor="password-current-password">Current password</Label>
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
                  <Label htmlFor="new-password">New password</Label>
                  <Input
                    id="new-password"
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    placeholder="At least 8 characters"
                    className="h-11 rounded-xl border-slate-200 bg-white shadow-none"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm-password">Confirm password</Label>
                  <Input
                    id="confirm-password"
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    placeholder="Repeat new password"
                    className="h-11 rounded-xl border-slate-200 bg-white shadow-none"
                  />
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">
                Passwords are handled only by Supabase Auth and are never saved in portal profile
                data.
              </p>
              <Button disabled={saving || demoMode} className="mt-1 h-11 rounded-xl bg-[#173c5a]">
                <KeyRound className="mr-1 h-4 w-4" />
                {demoMode ? "Unavailable in preview" : saving ? "Saving…" : "Change password"}
              </Button>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function PortalShell({ active, onNavigate, nav, children }: PortalShellProps) {
  const { user, demoMode, signOut } = useAuth();
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(true);
  const [accountSettingsOpen, setAccountSettingsOpen] = useState(false);
  const notifications =
    user?.role === "student"
      ? [
          { title: "Friday conversation club", meta: "Elena Rossi · 2 hours ago" },
          { title: "Homework record updated", meta: "English B2 · Yesterday" },
        ]
      : [
          { title: "2 homework exceptions recorded", meta: "English B2 · Today" },
          { title: "Monday attendance is incomplete", meta: "English A2 · Yesterday" },
        ];

  return (
    <div className="portal-surface min-h-screen text-slate-800">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-white/60 bg-white/35 px-5 py-6 backdrop-blur-2xl lg:flex lg:flex-col">
        <Link to="/" className="flex items-center px-2 py-1">
          <img src={auraUniversityLogo} alt="Aura" className="h-auto w-36" />
        </Link>

        <div className="mt-10 flex-1">
          <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
            Workspace
          </p>
          <PortalNavigation nav={nav} active={active} onNavigate={onNavigate} />
        </div>

        <button
          type="button"
          onClick={() => setAccountSettingsOpen(true)}
          className="mb-3 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-500 transition-colors hover:bg-white/60 hover:text-slate-900"
        >
          <Settings2 className="h-[18px] w-[18px]" strokeWidth={1.8} />
          Account settings
        </button>

        <div className="rounded-2xl border border-white/70 bg-white/50 p-3">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d7e9f4] text-xs font-semibold text-[#315e7d]">
              {user?.initials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-800">{user?.name}</p>
              <p className="truncate text-[11px] capitalize text-slate-400">{user?.role}</p>
            </div>
          </div>
        </div>
      </aside>

      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-20 border-b border-white/50 bg-[#f4f8f8]/70 px-4 py-3 backdrop-blur-2xl sm:px-7 lg:px-10">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4">
            <div className="flex items-center gap-3 lg:hidden">
              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon" className="rounded-xl">
                    <Menu className="h-5 w-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="w-[280px] border-white/60 bg-[#eef4f5]/95 p-6">
                  <SheetHeader className="sr-only">
                    <SheetTitle>Portal navigation</SheetTitle>
                  </SheetHeader>
                  <Link to="/" className="mb-9 flex items-center py-1">
                    <img src={auraUniversityLogo} alt="Aura" className="h-auto w-36" />
                  </Link>
                  <PortalNavigation nav={nav} active={active} onNavigate={onNavigate} />
                </SheetContent>
              </Sheet>
              <img src={auraUniversityLogo} alt="Aura" className="h-auto w-20" />
            </div>

            <div className="ml-auto flex items-center gap-2">
              {demoMode && (
                <span className="hidden rounded-full bg-amber-100/80 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-700 sm:inline">
                  Preview data
                </span>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    aria-label="Open notifications"
                    variant="ghost"
                    size="icon"
                    className="relative rounded-xl bg-white/40"
                  >
                    <Bell className="h-[18px] w-[18px]" />
                    {hasUnreadNotifications && (
                      <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-sky-500" />
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-80 rounded-2xl p-2">
                  <DropdownMenuLabel className="flex items-center justify-between px-3 py-2">
                    <span>Notifications</span>
                    <span className="text-[10px] font-medium text-sky-700">
                      {hasUnreadNotifications ? "2 new" : "All caught up"}
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {notifications.map((notification) => (
                    <DropdownMenuItem
                      key={notification.title}
                      onClick={() => {
                        setHasUnreadNotifications(false);
                        onNavigate("announcements");
                      }}
                      className="items-start gap-3 rounded-xl px-3 py-3"
                    >
                      <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-700">
                        <Bell className="h-3.5 w-3.5" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-medium text-slate-800">
                          {notification.title}
                        </span>
                        <span className="mt-1 block text-[11px] text-slate-400">
                          {notification.meta}
                        </span>
                      </span>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => {
                      setHasUnreadNotifications(false);
                      onNavigate("announcements");
                    }}
                    className="justify-center rounded-xl py-2 text-xs font-medium text-sky-700"
                  >
                    <CheckCircle2 className="h-4 w-4" /> View all announcements
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-2 rounded-xl bg-white/45 p-1.5 pr-2 text-left hover:bg-white/70">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#17324b] text-[11px] font-semibold text-white">
                      {user?.initials}
                    </span>
                    <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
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
                    <Settings2 className="h-4 w-4" /> Account settings
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => void signOut()} className="gap-2">
                    <LogOut className="h-4 w-4" /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] px-4 pb-14 pt-7 sm:px-7 lg:px-10 lg:pt-10">
          {active !== "overview" && (
            <button
              type="button"
              onClick={() => onNavigate("overview")}
              className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/70 bg-white/50 px-4 py-2 text-xs font-medium text-slate-600 shadow-sm backdrop-blur transition-colors hover:bg-white hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to overview
            </button>
          )}
          {children}
        </main>
      </div>
      <AccountSettingsDialog open={accountSettingsOpen} onOpenChange={setAccountSettingsOpen} />
    </div>
  );
}
