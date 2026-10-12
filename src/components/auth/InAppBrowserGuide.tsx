import { useRef, useState } from "react";
import { Check, Compass, Copy, ExternalLink, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { gsap, useGSAP } from "@/lib/motion";
import {
  browserOpeningInstructions,
  externalBrowserUrl,
  launchExternalBrowser,
  type InAppBrowserContext,
} from "@/lib/in-app-browser";

export function InAppBrowserGuide({
  context,
  displayName,
  inactiveLinkTitle,
  url,
  busy,
  manualFallback,
  onHandoff,
  switchingAccount,
  onContinue,
}: {
  context: InAppBrowserContext;
  displayName: string | null;
  inactiveLinkTitle?: string;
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
  const instructions = browserOpeningInstructions(context);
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
    if (busy || (manualFallback && !inactiveLinkTitle)) return;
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
        {tr(inactiveLinkTitle ?? (manualFallback ? "Welcome to Aura" : "Open in your browser"))}
      </h2>
      <p data-browser-guide className="mt-4 text-base leading-7 text-slate-600">
        {tr(
          inactiveLinkTitle
            ? "Continue in your browser to access your portal. If you're not signed in, use your email and password."
            : "Open this page in your browser to keep your sign-in for next time.",
        )}
      </p>
      <section
        data-browser-guide
        data-browser-open-instructions
        className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4"
      >
        <h3 className="mb-3 flex items-center gap-3 text-base font-semibold text-[#173c5a]">
          {toolbar ? (
            <Compass className="h-5 w-5 shrink-0" aria-hidden="true" />
          ) : (
            <MoreHorizontal className="h-5 w-5 shrink-0" aria-hidden="true" />
          )}
          {context.appName
            ? tr("Open from {value0}", { value0: context.appName })
            : tr("Open from this app")}
        </h3>
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-700">
          {instructions.map((instruction) => (
            <li key={instruction} className="pl-1">
              {tr(instruction)}
            </li>
          ))}
        </ol>
      </section>
      {launch && (!manualFallback || inactiveLinkTitle) && (
        <Button
          data-browser-guide
          onClick={open}
          disabled={busy}
          className="mt-5 min-h-12 w-full whitespace-normal rounded-xl bg-[#173c5a] py-3 text-base text-white hover:bg-[#244d6b]"
        >
          {safari ? <Compass /> : <ExternalLink />}
          {tr(inactiveLinkTitle ? "Continue to browser" : safari ? "Open Safari" : "Open browser")}
        </Button>
      )}
      <section data-browser-guide data-browser-copy-alternative className="mt-7">
        <h3 className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <span aria-hidden="true" className="h-px flex-1 bg-slate-200" />
          {tr("Or copy the link")}
          <span aria-hidden="true" className="h-px flex-1 bg-slate-200" />
        </h3>
        <p className="mb-4 mt-4 text-sm leading-6 text-slate-600">
          {tr(
            safari
              ? "Copy your sign-in link, then open Safari and paste it into the address bar."
              : "Copy your sign-in link, then open your usual browser and paste it into the address bar.",
          )}
        </p>
        <Button
          variant="outline"
          onClick={() => void copy()}
          disabled={busy}
          className="min-h-12 w-full whitespace-normal rounded-xl border-slate-300 py-3 text-base text-[#173c5a]"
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
            <input
              aria-label={tr("Sign-in link")}
              readOnly
              value={url}
              onFocus={(event) => event.target.select()}
              className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            />
          </label>
        )}
      </section>
      {!inactiveLinkTitle && (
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
      )}
    </div>
  );
}
