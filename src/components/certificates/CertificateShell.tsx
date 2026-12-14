import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight, Award, Check, Link2, LogOut, Settings2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { AuraLogo } from "@/components/AuraLogo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { GlassButton, GlassSurface } from "@/components/ui/portal-glass";
import { useAuth } from "@/context/AuthProvider";
import { usePwa } from "@/context/PwaProvider";
import { usePortalAppearance } from "@/hooks/use-portal-appearance";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { certificateVerificationUrl } from "@/lib/certificates/presentation";
import { copyText } from "@/lib/clipboard";
import "./certificates.css";

export function CertificateShell({
  children,
  verify = false,
  cohort,
}: {
  children: ReactNode;
  verify?: boolean;
  cohort?: string;
}) {
  const { tr } = usePortalI18n();
  const { user, loading, signOut } = useAuth();
  const { setSettingsOpen } = usePwa();
  const glass = usePortalAppearance() === "glass";
  return (
    <div
      className={`cert-shell ${glass ? "portal-themed-workspace portal-glass-workspace" : "cert-classic"}`}
    >
      <a href="#certificate-content" className="portal-skip-link">
        {tr("Skip to content")}
      </a>
      <header className="cert-header print:hidden">
        <div className="cert-location">
          <GlassSurface aria-hidden="true" className="cert-material" />
          <Link to="/" className="cert-brand">
            <AuraLogo alt="Aura Academy" sizes="100px" className="w-24" />
          </Link>
          {verify ? (
            <Link to="/certificates" className="cert-back">
              <ArrowLeft size={17} />
              {tr("Certificate portal")}
            </Link>
          ) : (
            user && (
              <Link
                to="/portal"
                search={cohort ? { view: "performance", cohort } : {}}
                className="cert-back"
              >
                <ArrowLeft size={17} />
                {tr("Learning center")}
              </Link>
            )
          )}
        </div>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-3">
          <LanguageSwitcher glass />
          <GlassButton
            aria-label={tr("Settings")}
            title={tr("Settings")}
            className="cert-icon"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings2 size={18} />
          </GlassButton>
          {!verify &&
            (user ? (
              <GlassButton
                aria-label={tr("Sign out")}
                title={tr("Sign out")}
                className="cert-icon"
                onClick={() => void signOut()}
              >
                <LogOut size={18} />
              </GlassButton>
            ) : (
              !loading && (
                <Link to="/login" search={{ returnTo: "/certificates" }} className="cert-link">
                  <span className="hidden sm:inline">{tr("Student & staff sign in")}</span>
                  <span className="sm:hidden">{tr("Sign in")}</span>
                  <ArrowUpRight size={16} />
                </Link>
              )
            ))}
        </div>
      </header>
      {children}
    </div>
  );
}

// A decorative miniature of the academy's paper stock, without loading PDF artwork per row.
export function CertificateMark() {
  return (
    <div aria-hidden="true" className="cert-mark">
      <AuraLogo alt="" sizes="96px" className="w-1/2" />
      <i />
      <i />
      <i />
      <Award size={28} strokeWidth={1.6} />
    </div>
  );
}

export function CopyVerification({ token }: { token: string }) {
  const { tr } = usePortalI18n();
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const { user } = useAuth();
  const url = certificateVerificationUrl(token);
  useEffect(() => {
    if (state !== "copied") return;
    const timer = setTimeout(() => setState("idle"), 2400);
    return () => clearTimeout(timer);
  }, [state]);
  if (state === "manual")
    return (
      <label className="grid min-w-0 gap-1 text-xs">
        {tr("Copy this verification link")}
        <input
          className="rounded-lg border bg-white px-3 text-sm"
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
        />
      </label>
    );
  return (
    <GlassButton
      className="cert-copy"
      onClick={() =>
        void copyText(url).then(
          () => setState("copied"),
          () => setState("manual"),
        )
      }
    >
      <span className="cert-copy-label" aria-live="polite" aria-atomic="true">
        <span aria-hidden={state === "copied"}>
          <Link2 size={16} />
          {tr(user?.role === "admin" ? "Copy link" : "Copy verification link")}
        </span>
        <span aria-hidden={state !== "copied"}>
          <Check size={16} />
          {tr("Link copied")}
        </span>
      </span>
    </GlassButton>
  );
}
