import { useRef, useState } from "react";
import { ArrowRight, Check, Compass, Copy, ExternalLink, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { gsap, useGSAP } from "@/lib/motion";
import {
  externalBrowserUrl,
  launchExternalBrowser,
  type InAppBrowserContext,
} from "@/lib/in-app-browser";

export function InAppBrowserGuide({
  context,
  displayName,
  url,
  busy,
  manualFallback,
  onHandoff,
  switchingAccount,
  onContinue,
}: {
  context: InAppBrowserContext;
  displayName: string | null;
  url: string;
  busy: boolean;
  manualFallback: boolean;
  onHandoff: () => void;
  switchingAccount: boolean;
  onContinue: () => void;
}) {
  const { tr } = usePortalI18n();
  const root = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const launch = externalBrowserUrl(url, context);
  const safari = context.platform === "ios";
  const toolbar = context.guidance === "safari-toolbar";
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("[data-browser-guide]", {
          y: 10,
          opacity: 0,
          duration: 0.42,
          stagger: 0.05,
          ease: "power3.out",
          clearProps: "transform,opacity",
        });
      });
      return () => media.revert();
    },
    { scope: root, dependencies: [manualFallback], revertOnUpdate: true },
  );
  const open = () => {
    if (busy || manualFallback) return;
    onHandoff();
    if (launch) {
      // A synchronous click preserves native user activation. The app may
      // block the scheme; neither a timer nor a redirect consumes the token.
      try {
        launchExternalBrowser(launch);
      } catch {
        /* The visual guide stays available. */
      }
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  };
  return (
    <div ref={root} data-browser-exit-guide>
      <div
        data-browser-guide
        className="mb-7 flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-100 text-[#173c5a]"
      >
        {safari ? <Compass className="h-8 w-8" /> : <ExternalLink className="h-7 w-7" />}
      </div>
      {displayName && (
        <p data-browser-guide className="mb-3 break-words text-base font-medium text-slate-600">
          {tr("Hi, {value0}", { value0: displayName })}
        </p>
      )}
      <h2
        data-browser-guide
        className="font-serif text-4xl leading-tight tracking-tight text-slate-900"
      >
        {tr(manualFallback ? "Welcome to Aura" : "Open in your browser")}
      </h2>
      <p data-browser-guide className="mt-4 text-base leading-7 text-slate-600">
        {tr(
          manualFallback
            ? safari
              ? "Copy your sign-in link, then open Safari and paste it into the address bar."
              : "Copy your sign-in link, then open your usual browser and paste it into the address bar."
            : "Keep your sign-in for next time.",
        )}
      </p>
      {!manualFallback && (
        <div
          data-browser-guide
          className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4"
        >
          <div aria-hidden="true" className="mb-3 flex items-center gap-3 text-[#173c5a]">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white">
              {toolbar ? <Compass className="h-6 w-6" /> : <MoreHorizontal className="h-6 w-6" />}
            </span>
            {!toolbar && (
              <>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="inline-flex min-w-0 items-center gap-2 text-sm font-semibold">
                  <ExternalLink className="h-4 w-4 shrink-0" />
                  <span>{tr("Open in browser")}</span>
                </span>
              </>
            )}
            {toolbar && <span className="text-sm font-semibold">{tr("Safari")}</span>}
          </div>
          <p className="text-sm leading-6 text-slate-700">
            {tr(
              toolbar
                ? "Tap the Safari icon in the app's browser toolbar."
                : "Tap the app's menu (⋯ or ⋮), then Open in browser.",
            )}
          </p>
        </div>
      )}
      {launch && !manualFallback && (
        <Button
          data-browser-guide
          onClick={open}
          disabled={busy}
          className="mt-5 min-h-12 w-full rounded-xl bg-[#173c5a] text-base text-white hover:bg-[#244d6b]"
        >
          {safari ? <Compass /> : <ExternalLink />}
          {tr(safari ? "Open Safari" : "Open browser")}
        </Button>
      )}
      {manualFallback && (
        <div data-browser-guide className="mt-6">
          <Button
            onClick={() => void copy()}
            disabled={busy}
            className="min-h-12 w-full rounded-xl bg-[#173c5a] text-base text-white hover:bg-[#244d6b]"
          >
            {copied ? <Check /> : <Copy />}
            {tr(copied ? "Link copied" : "Copy sign-in link")}
          </Button>
          {copied && (
            <span role="status" className="sr-only">
              {tr("Link copied")}
            </span>
          )}
          {copyFailed && (
            <label className="mt-4 block">
              <span className="mb-2 block text-sm text-slate-600">
                {tr("Select and copy the sign-in link below.")}
              </span>
              <span className="sr-only">{tr("Sign-in link")}</span>
              <input
                aria-label={tr("Sign-in link")}
                readOnly
                value={url}
                onFocus={(event) => event.target.select()}
                className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              />
            </label>
          )}
        </div>
      )}
      {!manualFallback && (!launch || copyFailed) && (
        <details
          data-browser-guide
          className="mt-3 text-sm text-slate-600"
          open={copyFailed ? true : undefined}
        >
          <summary className="flex min-h-11 cursor-pointer items-center font-medium text-[#173c5a] underline-offset-4 hover:underline">
            {tr("Can't open it?")}
          </summary>
          <div className="pb-3">
            <Button
              variant="outline"
              onClick={() => void copy()}
              disabled={busy}
              className="min-h-11 w-full rounded-xl"
            >
              {copied ? <Check /> : <Copy />}
              {tr(copied ? "Link copied" : "Copy link instead")}
            </Button>
            {copied && (
              <p role="status" className="mt-2 text-sm leading-6 text-emerald-800">
                {tr("Paste it into Safari or your usual browser.")}
              </p>
            )}
            {copyFailed && (
              <label className="mt-2 block">
                <span className="sr-only">{tr("Sign-in link")}</span>
                <input
                  readOnly
                  value={url}
                  onFocus={(event) => event.target.select()}
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                />
              </label>
            )}
          </div>
        </details>
      )}
      <Button
        data-browser-guide
        variant="ghost"
        onClick={onContinue}
        disabled={busy}
        className="mt-4 min-h-11 w-full whitespace-normal rounded-xl py-3 text-sm font-medium text-slate-600"
      >
        {tr(
          busy
            ? "Signing you in…"
            : switchingAccount
              ? "Switch account and continue here"
              : "Continue here",
        )}
      </Button>
    </div>
  );
}
