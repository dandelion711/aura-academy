import { usePortalAppearance } from "@/hooks/use-portal-appearance";
import { GlassButton, GlassSurface } from "@/components/ui/portal-glass";
import { useWidgetNavigation } from "@/hooks/use-widget-navigation";
import { usePageEntrance } from "@/hooks/use-page-entrance";
import { useNavigationIndicator } from "@/hooks/use-navigation-indicator";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { NotificationBell, NotificationInbox } from "./NotificationCenter";
import { PortalRecordDetail } from "./MonthlyReports";
import { usePortalLocation, type PortalNavigationOptions } from "@/hooks/use-portal-location";
import { PortalDetailProvider } from "./PortalDetail";
import { PortalActionMenu } from "@/components/ui/portal-action-menu";
import { PortalLocationCapsule } from "./PortalLocationCapsule";
import { usePortalDetailInfo } from "@/hooks/use-portal-detail";
import { useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2, ChevronDown, LogOut, Menu, Settings2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { AuraLogo } from "@/components/AuraLogo";
import { useAuth } from "@/context/AuthProvider";
import { usePwa } from "@/context/PwaProvider";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type PortalNavItem = { id: string; label: string; icon: LucideIcon; widget?: string };

type PortalShellProps = {
  active: string;
  onNavigate: (id: string, options?: PortalNavigationOptions) => void;
  nav: PortalNavItem[];
  children: ReactNode;
  motionKey?: string;
};

function PortalNavigation({
  nav,
  active,
  onNavigate,
  motionEnabled = false,
  glass = false,
}: Pick<PortalShellProps, "nav" | "active" | "onNavigate"> & {
  motionEnabled?: boolean;
  glass?: boolean;
}) {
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
      {motionEnabled &&
        (glass ? (
          <GlassSurface data-nav-indicator aria-hidden="true" className="portal-nav-indicator" />
        ) : (
          <span data-nav-indicator aria-hidden="true" className="portal-nav-indicator" />
        ))}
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
          </button>
        );
      })}
    </nav>
  );
}

export function PortalShell({ active, onNavigate, nav, children, motionKey }: PortalShellProps) {
  return (
    <PortalDetailProvider>
      <PortalShellContent active={active} onNavigate={onNavigate} nav={nav} motionKey={motionKey}>
        {children}
      </PortalShellContent>
    </PortalDetailProvider>
  );
}

function PortalShellContent({ active, onNavigate, nav, children, motionKey }: PortalShellProps) {
  const { tr } = usePortalI18n();
  const detail = usePortalDetailInfo();
  const { setSettingsOpen } = usePwa();

  const { user, demoMode, signOut } = useAuth();
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const { location } = usePortalLocation();
  const content = useRef<HTMLDivElement>(null);
  const student = user?.role === "student";
  const appearance = usePortalAppearance();
  const glass = student && appearance === "glass";
  const navigateRoute = useNavigate();
  const BackButton = glass ? GlassButton : "button";
  const viewKey = [
    active,
    location.report,
    location.lesson,
    location.announcement,
    location.cohort,
    motionKey,
  ].join(":");
  const main = useRef<HTMLElement>(null);
  const widgetNavigation = useWidgetNavigation(main, viewKey, active);
  usePageEntrance(content, viewKey, true, widgetNavigation.entranceMode);
  const navigate = (id: string) => {
    widgetNavigation.navigate(id, nav.find((item) => item.id === id)?.widget, onNavigate);
  };
  const activeLabel = tr(nav.find((item) => item.id === active)?.label ?? "Overview");

  return (
    <div
      onClickCapture={widgetNavigation.onClickCapture}
      className={`portal-surface learning-workspace min-h-screen text-slate-800 ${student ? `student-workspace ${glass ? "student-glass-workspace" : "student-classic-workspace"}` : "staff-workspace"}`}
    >
      <a href="#portal-content" className="portal-skip-link">
        {tr("Skip to content")}
      </a>
      <aside className="portal-sidebar fixed inset-y-0 left-0 z-30 hidden w-[248px] px-5 py-6 lg:flex lg:flex-col">
        {glass && <GlassSurface aria-hidden="true" className="student-sidebar-glass" />}
        <Link to="/" className="portal-brand flex items-center px-2 py-1">
          <AuraLogo alt="Aura" className="h-auto w-36" />
        </Link>

        <p className="mt-4 px-3 text-xs font-medium text-slate-500">{tr("Learning center")}</p>

        <div className="mt-8 min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
          <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600">
            {tr("Workspace")}
          </p>
          <PortalNavigation
            nav={nav}
            active={active}
            onNavigate={navigate}
            motionEnabled
            glass={glass}
          />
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
            onClick={() => setSettingsOpen(true)}
            className="mb-3 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-500 transition-colors hover:bg-white/60 hover:text-slate-900"
          >
            <Settings2 className="h-[18px] w-[18px]" strokeWidth={1.8} /> {tr("Settings")}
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

      <div className="portal-frame lg:pl-[248px]">
        <header
          className={`${glass ? "student-chrome" : "portal-toolbar"} sticky top-0 z-20 px-4 py-3 sm:px-7 lg:px-10`}
        >
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 sm:gap-4">
            <div
              className={`flex min-w-0 items-center gap-2 ${glass ? "student-location-group" : "lg:hidden"}`}
            >
              <AuraLogo alt="" aria-hidden="true" sizes="96px" className="sr-only" />
              {glass ? (
                <PortalActionMenu
                  aria-label={tr("Portal navigation")}
                  className="student-mobile-menu aura-menu-navigation shrink-0 lg:hidden"
                  align="start"
                  width={250}
                  icon={<Menu aria-hidden="true" className="h-5 w-5" />}
                  items={[
                    {
                      label: <AuraLogo alt="Aura" sizes="96px" className="h-auto w-24" />,
                      onSelect: () => void navigateRoute({ to: "/" }),
                    },
                    ...nav.map((item) => {
                      const Icon = item.icon;
                      return {
                        icon: <Icon aria-hidden="true" strokeWidth={1.8} />,
                        label: (
                          <span
                            aria-current={active === item.id ? "page" : undefined}
                            className={active === item.id ? "font-semibold" : ""}
                          >
                            {tr(item.label)}
                          </span>
                        ),
                        onSelect: () => navigate(item.id),
                      };
                    }),
                    "separator",
                    {
                      label: tr("Certificate portal"),
                      icon: <CheckCircle2 aria-hidden="true" />,
                      onSelect: () => void navigateRoute({ to: "/certificates" }),
                    },
                    {
                      label: tr("Settings"),
                      icon: <Settings2 aria-hidden="true" />,
                      onSelect: () => setSettingsOpen(true),
                    },
                  ]}
                />
              ) : (
                <DropdownMenu open={mobileNavigationOpen} onOpenChange={setMobileNavigationOpen}>
                  <DropdownMenuTrigger asChild>
                    <Button
                      aria-label={tr("Portal navigation")}
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 shrink-0 rounded-full lg:hidden"
                    >
                      <Menu aria-hidden="true" className="h-5 w-5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    className="w-max max-w-[calc(100vw-16px)] rounded-xl p-1"
                  >
                    <DropdownMenuItem asChild className="min-h-11 rounded-lg px-3">
                      <Link to="/">
                        <AuraLogo alt="Aura" sizes="96px" className="h-auto w-24" />
                      </Link>
                    </DropdownMenuItem>
                    {nav.map((item) => {
                      const Icon = item.icon;
                      return (
                        <DropdownMenuItem
                          key={item.id}
                          aria-current={active === item.id ? "page" : undefined}
                          onSelect={() => navigate(item.id)}
                          className={`min-h-11 gap-3 rounded-lg px-3 ${active === item.id ? "!bg-sky-200/80 font-medium text-slate-900" : "text-slate-600"}`}
                        >
                          <Icon aria-hidden="true" strokeWidth={1.8} />
                          <span className="min-w-0 flex-1 break-words">{tr(item.label)}</span>
                        </DropdownMenuItem>
                      );
                    })}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      asChild
                      className="min-h-11 gap-3 rounded-lg px-3 text-slate-600"
                    >
                      <Link to="/certificates">
                        <CheckCircle2 aria-hidden="true" strokeWidth={1.8} />
                        {tr("Certificate portal")}
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setSettingsOpen(true)}
                      className="min-h-11 gap-3 rounded-lg px-3 text-slate-600"
                    >
                      <Settings2 aria-hidden="true" /> {tr("Settings")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {glass ? (
                <PortalLocationCapsule
                  className={active === "overview" && !detail ? "student-location-overview" : ""}
                >
                  {(active !== "overview" || detail) && (
                    <GlassButton
                      aria-label={tr(detail ? "Back" : "Back to overview")}
                      onClick={detail ? detail.onBack : () => navigate("overview")}
                      className="aura-glass-icon student-location-back portal-overview-back"
                    >
                      <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                    </GlassButton>
                  )}
                  <nav aria-label={tr("Breadcrumb")} className="min-w-0 self-stretch">
                    {active !== "overview" || detail ? (
                      <button
                        type="button"
                        aria-label={tr(detail ? "Back" : "Back to overview")}
                        onClick={detail ? detail.onBack : () => navigate("overview")}
                        className="student-location-label student-location-action h-full w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
                      >
                        <span className="student-location-root">{tr("Learning center")}</span>
                        <span aria-current="page" className="student-location-current">
                          {detail?.title ?? activeLabel}
                        </span>
                      </button>
                    ) : (
                      <div className="student-location-label">
                        <span className="student-location-root">{tr("Learning center")}</span>
                        <span aria-current="page" className="student-location-current">
                          {activeLabel}
                        </span>
                      </div>
                    )}
                  </nav>
                </PortalLocationCapsule>
              ) : (
                <span className="truncate text-sm font-semibold text-slate-800">
                  {detail?.title ?? activeLabel}
                </span>
              )}
            </div>

            {!glass && (
              <nav
                aria-label={tr("Breadcrumb")}
                className="hidden min-w-0 items-center gap-3 text-sm lg:flex"
              >
                <span className="text-slate-500">{tr("Learning center")}</span>
                <ChevronDown aria-hidden="true" className="h-3 w-3 -rotate-90 text-slate-400" />
                {detail ? (
                  <>
                    <button
                      type="button"
                      onClick={detail.onBack}
                      className="shrink-0 rounded-lg px-2 text-slate-600 hover:text-slate-900"
                    >
                      {activeLabel}
                    </button>
                    <ChevronDown
                      aria-hidden="true"
                      className="h-3 w-3 shrink-0 -rotate-90 text-slate-400"
                    />
                    <span aria-current="page" className="truncate font-medium text-slate-800">
                      {detail.title}
                    </span>
                  </>
                ) : (
                  <span aria-current="page" className="truncate font-medium text-slate-800">
                    {activeLabel}
                  </span>
                )}
              </nav>
            )}

            <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
              {demoMode && (
                <span className="hidden rounded-full bg-amber-100/80 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-700 sm:inline">
                  {tr("Preview data")}
                </span>
              )}
              {(user?.role === "student" || user?.role === "teacher") && (
                <LanguageSwitcher glass={glass} />
              )}
              <NotificationBell glass={glass} />
              {glass ? (
                <PortalActionMenu
                  aria-label={tr("Your account")}
                  className="aura-menu-account"
                  align="end"
                  width={250}
                  icon={
                    <span className="aura-menu-trigger-content">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#17324b] text-[11px] font-semibold text-white">
                        {user?.initials}
                      </span>
                      <ChevronDown aria-hidden="true" className="hidden h-3.5 w-3.5 sm:block" />
                    </span>
                  }
                  items={[
                    {
                      disabled: true,
                      label: (
                        <span className="aura-menu-heading">
                          <span className="block text-sm">{user?.name}</span>
                          <span className="block break-all text-xs font-normal text-slate-500">
                            {user?.email}
                          </span>
                        </span>
                      ),
                    },
                    "separator",
                    {
                      label: tr("Settings"),
                      icon: <Settings2 aria-hidden="true" />,
                      onSelect: () => setSettingsOpen(true),
                    },
                    {
                      label: tr("Sign out"),
                      icon: <LogOut aria-hidden="true" />,
                      onSelect: () => void signOut(),
                    },
                  ]}
                />
              ) : (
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
                    <DropdownMenuItem onSelect={() => setSettingsOpen(true)} className="gap-2">
                      <Settings2 className="h-4 w-4" /> {tr("Settings")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => void signOut()} className="gap-2">
                      <LogOut className="h-4 w-4" /> {tr("Sign out")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
        </header>

        <div className="portal-app-frame" data-portal-surface={widgetNavigation.surface}>
          <div className="portal-app-mask">
            <main
              ref={main}
              id="portal-content"
              tabIndex={-1}
              className="portal-main mx-auto max-w-[1440px] px-4 pb-14 pt-7 sm:px-7 lg:px-10 lg:pt-9"
            >
              {!glass && active !== "overview" && !detail && (
                <BackButton
                  type="button"
                  onClick={() => navigate("overview")}
                  className={
                    glass
                      ? "portal-overview-back"
                      : "portal-overview-back sticky top-[calc(5.5rem+env(safe-area-inset-top,0px))] z-10 mb-5 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/70 bg-white/95 px-4 py-2 text-xs font-medium text-slate-600 shadow-sm backdrop-blur transition-colors hover:bg-white hover:text-slate-900"
                  }
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> {tr("Back to overview")}
                </BackButton>
              )}
              <div ref={content}>
                <div data-motion-content>
                  {active === "notifications" ? (
                    <NotificationInbox glass={glass} />
                  ) : location.report || location.lesson || location.announcement ? (
                    <PortalRecordDetail />
                  ) : (
                    children
                  )}
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}
