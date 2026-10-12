import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { InAppBrowserGuide } from "@/components/auth/InAppBrowserGuide";
import { useAuth } from "@/context/AuthProvider";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { gsap, useGSAP } from "@/lib/motion";
import {
  inspectLoginLink,
  LoginLinkError,
  loginLinkErrorMessage,
  loginLinkUrl,
  readLoginLinkToken,
  type LoginLinkState,
} from "@/lib/login-links";
import {
  browserHandoffUrl,
  detectInAppBrowser,
  externalBrowserUrl,
  isBrowserHandoff,
  launchExternalBrowser,
  type InAppBrowserContext,
} from "@/lib/in-app-browser";
import auraUniversityLogo from "@/assets/aura-university-logo.png";
import mascotLeanGreet from "@/assets/mascot-lean-greet.png";

const titles: Record<LoginLinkState, string> = {
  valid: "Welcome to Aura",
  expired: "This link has expired.",
  used: "This link has already been used.",
  revoked: "This link has been replaced or revoked.",
  invalid: "This sign-in link isn't valid.",
  unavailable: "This account isn't available.",
};
export function StudentLinkPage({ browserDestination = false }: { browserDestination?: boolean }) {
  const { tr } = usePortalI18n();
  const { user, loading, signInWithLink, authError, canRetryProfile, retryProfile } = useAuth();
  const navigate = useNavigate();
  const root = useRef<HTMLDivElement>(null);
  const attempting = useRef(false);
  const autoToken = useRef<string | null>(null);
  const retainedToken = useRef<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<LoginLinkState | "checking" | "error">("checking");
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [validatedToken, setValidatedToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [browser, setBrowser] = useState<InAppBrowserContext | null>(null);
  const [forcedGuide, setForcedGuide] = useState(false);
  const [handoff, setHandoff] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [checkRevision, setCheckRevision] = useState(0);

  useEffect(() => {
    const changeLink = () => {
      retainedToken.current = null;
      setSubmitted(false);
      setMessage("");
      setForcedGuide(false);
      setCheckRevision((value) => value + 1);
    };
    window.addEventListener("hashchange", changeLink);
    return () => window.removeEventListener("hashchange", changeLink);
  }, []);

  useEffect(() => {
    let active = true;
    const next = retainedToken.current ?? readLoginLinkToken(window.location.hash);
    retainedToken.current = next;
    setToken(next);
    setHandoff(isBrowserHandoff(window.location.hash));
    setDisplayName(null);
    setValidatedToken(null);
    const context = detectInAppBrowser({
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      touchPoints: navigator.maxTouchPoints,
      standalone:
        window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
    });
    setBrowser(context);
    if (!next) {
      setState("invalid");
      return;
    }
    setState("checking");
    void inspectLoginLink(next)
      .then((info) => {
        if (!active) return;
        setDisplayName(info.state === "valid" ? info.display_name?.trim() || null : null);
        setValidatedToken(info.state === "valid" ? next : null);
        setState(info.state);
        // Keep terminal links available for native handoff and its manual
        // fallback. The destination checks their status again without redeeming.
        if (
          info.state !== "valid" &&
          !(context.isInApp && (info.state === "expired" || info.state === "used"))
        )
          window.history.replaceState(window.history.state, "", window.location.pathname);
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => {
      active = false;
    };
  }, [checkRevision]);

  useEffect(() => {
    if (browserDestination || !browser?.isInApp || !token || busy || submitted || forcedGuide)
      return;

    const destination = browserHandoffUrl(loginLinkUrl(window.location.origin, token));
    const fallback = () => {
      if (
        document.visibilityState === "hidden" ||
        readLoginLinkToken(window.location.hash) !== token
      )
        return;
      void navigate({
        to: "/sign-in/browser",
        hash: new URL(destination).hash.slice(1),
        replace: true,
      });
    };
    // Native schemes can fail silently. A page that stays visible receives
    // manual help; a successful handoff keeps the source idle while hidden.
    let fallbackDelay = 1200;
    if (!isBrowserHandoff(window.location.hash)) {
      const source = new URL(destination);
      source.pathname = window.location.pathname;
      window.history.replaceState(window.history.state, "", source.toString());
      setHandoff(true);
      const launch = externalBrowserUrl(destination, browser);
      if (launch) {
        try {
          launchExternalBrowser(launch);
        } catch {
          fallbackDelay = 0;
        }
      } else {
        fallbackDelay = 0;
      }
    } else {
      // Reloading a blocked attempt must never launch the native scheme again.
      fallbackDelay = 0;
    }
    const timer = window.setTimeout(fallback, fallbackDelay);
    const resume = () => {
      if (document.visibilityState === "visible") fallback();
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [browserDestination, browser, token, busy, submitted, forcedGuide, navigate]);

  useEffect(() => {
    if (submitted && !loading && user) void navigate({ to: "/portal" });
  }, [submitted, loading, user, navigate]);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const targets = gsap.utils
          .toArray<HTMLElement>("[data-link-entrance]")
          .filter((element) => element.getClientRects().length > 0);
        gsap.from(targets, {
          y: 18,
          opacity: 0,
          duration: 0.6,
          stagger: 0.07,
          ease: "power3.out",
          clearProps: "transform,opacity",
        });
      });
      return () => media.revert();
    },
    { scope: root },
  );
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("[data-link-state]", {
          y: 8,
          opacity: 0,
          duration: 0.3,
          ease: "power2.out",
          clearProps: "transform,opacity",
        });
      });
      return () => media.revert();
    },
    { scope: root, dependencies: [state, browser?.isInApp, forcedGuide], revertOnUpdate: true },
  );

  const continueSignIn = useCallback(async () => {
    if (!token || retainedToken.current !== token || attempting.current) return;
    attempting.current = true;
    setBusy(true);
    setMessage("");
    window.history.replaceState(window.history.state, "", window.location.pathname);
    try {
      await signInWithLink(token);
      await navigate({ to: "/portal" });
    } catch (error) {
      if (error instanceof LoginLinkError && error.code in titles)
        setState(error.code as LoginLinkState);
      else {
        setMessage(
          error instanceof LoginLinkError
            ? loginLinkErrorMessage(error)
            : error instanceof Error
              ? error.message
              : loginLinkErrorMessage(error),
        );
        // Redemption may have succeeded even if its response was lost. Recheck
        // before offering browser transfer or another sign-in attempt.
        try {
          setState((await inspectLoginLink(token)).state);
        } catch {
          setState("error");
        }
      }
      // A profile retry may complete a session already created by redemption.
      setSubmitted(true);
    } finally {
      setBusy(false);
      attempting.current = false;
    }
  }, [token, signInWithLink, navigate]);
  useEffect(() => {
    // The destination is reached by a deliberate browser transfer. Validate
    // first, wait for restored Auth, and never switch an existing account
    // automatically. A route/fragment flag is not proof of browser identity.
    if (
      !browserDestination ||
      state !== "valid" ||
      !browser ||
      browser.isInApp ||
      forcedGuide ||
      loading ||
      user ||
      canRetryProfile ||
      busy ||
      !token ||
      validatedToken !== token ||
      readLoginLinkToken(window.location.hash) !== token ||
      autoToken.current === token
    )
      return;
    autoToken.current = token;
    void continueSignIn();
  }, [
    browserDestination,
    state,
    browser,
    forcedGuide,
    loading,
    user,
    canRetryProfile,
    busy,
    token,
    validatedToken,
    continueSignIn,
  ]);
  const ready = state === "valid";
  const inactiveLink = state === "expired" || state === "used";
  const showGuide = (ready || inactiveLink) && Boolean(browser && (browser.isInApp || forcedGuide));
  return (
    <main className="portal-surface pwa-login-page relative isolate overflow-clip px-5 py-5 sm:px-8 sm:py-8">
      <div className="portal-orb portal-orb-one" />
      <div className="portal-orb portal-orb-two" />
      <div ref={root} className="relative mx-auto max-w-[1240px]">
        <div className="pwa-login-card grid overflow-hidden rounded-[32px] border border-white/70 bg-white/90 shadow-[0_32px_100px_rgba(30,47,67,0.13)] lg:grid-cols-[1.06fr_0.94fr]">
          <section className="relative hidden min-w-0 flex-col justify-between overflow-hidden bg-[#17324b] p-10 text-white lg:flex xl:p-14">
            <div className="absolute inset-0 opacity-50 [background:radial-gradient(circle_at_80%_18%,#477ba0_0,transparent_32%),radial-gradient(circle_at_12%_86%,#365f65_0,transparent_35%)]" />
            <Link to="/" className="relative w-fit">
              <img src={auraUniversityLogo} alt="Aura" className="w-36 brightness-0 invert" />
            </Link>
            <div className="relative my-10">
              <p
                data-link-entrance
                className="mb-5 text-xs font-semibold uppercase tracking-[0.22em] text-sky-200"
              >
                {tr("Your learning, in one place")}
              </p>
              <h1
                data-link-entrance
                className="max-w-md font-serif text-6xl font-light leading-[1.06] tracking-[-0.035em]"
              >
                {tr("Welcome back to Aura.")}
              </h1>
              <p data-link-entrance className="mt-7 max-w-sm text-base leading-7 text-slate-200">
                {tr("Less time signing in. More time learning.")}
              </p>
              <img
                data-link-entrance
                src={mascotLeanGreet}
                alt=""
                className="mt-10 h-44 w-44 object-contain"
              />
            </div>
            <p className="relative flex items-center gap-2 text-sm text-slate-200">
              <ShieldCheck className="h-4 w-4" />
              {tr("A private link. A familiar place.")}
            </p>
          </section>
          <section className="relative flex min-w-0 items-center justify-center px-6 pb-10 pt-24 sm:px-12 sm:pb-12 lg:py-24">
            <div className="absolute inset-x-6 top-5 flex items-center justify-between sm:inset-x-10 sm:top-7">
              <Link to="/" className="lg:hidden">
                <img src={auraUniversityLogo} alt="Aura" className="w-24" />
              </Link>
              <div className="ml-auto">
                <LanguageSwitcher />
              </div>
            </div>
            <div className="w-full max-w-md">
              {!showGuide && (
                <div
                  data-link-entrance
                  className="mb-7 flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-100 text-[#173c5a]"
                >
                  {state === "checking" || busy ? (
                    <Loader2 className="h-7 w-7 motion-safe:animate-spin" aria-hidden="true" />
                  ) : ready ? (
                    <KeyRound className="h-7 w-7" />
                  ) : (
                    <ShieldCheck className="h-7 w-7" />
                  )}
                </div>
              )}
              {showGuide && browser && token ? (
                <div key={`browser-${checkRevision}`} data-link-state>
                  <InAppBrowserGuide
                    context={browser}
                    displayName={displayName}
                    inactiveLinkTitle={inactiveLink ? titles[state] : undefined}
                    url={browserHandoffUrl(loginLinkUrl(window.location.origin, token))}
                    busy={busy || loading || canRetryProfile}
                    manualFallback={handoff || browserDestination}
                    onHandoff={() => {
                      // Record the attempt before native navigation, so both
                      // silent rejection and same-app reloads reach manual help.
                      setHandoff(true);
                      const source = new URL(
                        browserHandoffUrl(loginLinkUrl(window.location.origin, token)),
                      );
                      source.pathname = window.location.pathname;
                      window.history.replaceState(window.history.state, "", source.toString());
                    }}
                    switchingAccount={Boolean(user)}
                    onContinue={() => void continueSignIn()}
                  />
                </div>
              ) : (
                <div key={state} data-link-state aria-live="polite" aria-atomic="true">
                  <p
                    className={
                      ready && displayName
                        ? "mb-3 break-words text-base font-medium text-slate-600"
                        : "mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-slate-600"
                    }
                  >
                    {ready && displayName
                      ? tr("Hi, {value0}", { value0: displayName })
                      : tr("Student sign-in")}
                  </p>
                  <h2 className="font-serif text-4xl leading-tight tracking-tight text-slate-900">
                    {tr(
                      state === "checking"
                        ? "Checking your sign-in link…"
                        : state === "error"
                          ? "We couldn't check your link."
                          : titles[state],
                    )}
                  </h2>
                  <p className="mt-4 text-base leading-7 text-slate-600">
                    {tr(
                      ready
                        ? "Continue to your student portal."
                        : state === "checking"
                          ? "Your link stays unused until you choose to sign in."
                          : state === "error"
                            ? "Check your connection and try again, or use your email and password."
                            : inactiveLink
                              ? "Continue to your portal. If you're not signed in, use your email and password."
                              : "Request another link from an administrator, or sign in with your email and password.",
                    )}
                  </p>
                </div>
              )}
              {ready && user && !busy && !showGuide && (
                <p className="mt-5 rounded-xl border border-sky-100 bg-sky-50 p-4 text-sm leading-6 text-slate-700">
                  {tr(
                    "You're signed in as {value0}. Continuing will switch to the student account for this link.",
                    { value0: user.name },
                  )}
                </p>
              )}
              {(message || authError) && (
                <p
                  role="alert"
                  className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900"
                >
                  {tr(authError ?? message)}
                </p>
              )}
              {(!showGuide || canRetryProfile) && (
                <div className="mt-7 flex flex-col gap-3">
                  {ready && !showGuide && (
                    <Button
                      onClick={() => void continueSignIn()}
                      disabled={busy || loading || canRetryProfile}
                      className="h-auto min-h-12 whitespace-normal rounded-xl bg-[#173c5a] py-3 text-base text-white hover:bg-[#244d6b]"
                    >
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        {busy
                          ? tr("Signing you in…")
                          : displayName
                            ? tr("Sign in as {value0}", { value0: displayName })
                            : tr("Sign in")}
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0" />
                    </Button>
                  )}
                  {canRetryProfile && (
                    <Button onClick={() => void retryProfile()} className="min-h-12 rounded-xl">
                      {tr("Retry loading your account")}
                    </Button>
                  )}
                  {state === "error" && (
                    <Button
                      onClick={() => setCheckRevision((value) => value + 1)}
                      className="min-h-12 rounded-xl"
                    >
                      {tr("Try again")}
                    </Button>
                  )}
                  {inactiveLink && !showGuide && (
                    <Button
                      asChild
                      className="min-h-12 rounded-xl bg-[#173c5a] text-base text-white hover:bg-[#244d6b]"
                    >
                      <Link to="/portal">
                        {tr("Continue to portal")}
                        <ArrowRight className="h-4 w-4 shrink-0" />
                      </Link>
                    </Button>
                  )}
                </div>
              )}
              {!showGuide && (
                <div className="mt-7 border-t border-slate-200 pt-5 text-sm">
                  <Link
                    to="/login"
                    className="inline-flex min-h-11 items-center font-medium text-[#173c5a] underline-offset-4 hover:underline"
                  >
                    {tr("Sign in with email and password")}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                  {!ready && !inactiveLink && user && (
                    <Link to="/portal" className="mt-1 flex min-h-11 items-center text-[#173c5a]">
                      {tr("Go to my portal")}
                    </Link>
                  )}
                  {ready && browser?.platform !== "other" && (
                    <Button
                      variant="link"
                      onClick={() => setForcedGuide(true)}
                      disabled={busy}
                      className="min-h-11 px-0 text-slate-600"
                    >
                      {tr("Browser help")}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
