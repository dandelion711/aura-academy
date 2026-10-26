import { useEffect, useState } from "react";
import { CalendarPlus, Check, Copy, LoaderCircle } from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { manageCalendarSubscription } from "@/lib/calendar-subscription";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const button =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60";

export function CalendarSubscription() {
  const { tr } = usePortalI18n();
  const { demoMode } = useAuth();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!open || demoMode) return;
    let alive = true;
    setBusy(true);
    setReady(false);
    setError("");
    setCopied(false);
    setConfirmDisable(false);
    manageCalendarSubscription("status")
      .then((value) => {
        if (alive) {
          setUrl(value);
          setReady(true);
        }
      })
      .catch(() => {
        if (alive) setError("Could not load your calendar subscription. Try again.");
      })
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [open, demoMode, attempt]);

  async function manage(action: "enable" | "revoke") {
    setBusy(true);
    setError("");
    setCopied(false);
    try {
      setUrl(await manageCalendarSubscription(action));
      setConfirmDisable(false);
    } catch (error) {
      setError(
        error instanceof Error && error.message === "calendar_read_only"
          ? "This account has read-only access."
          : "Could not update your calendar subscription. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setError("");
    } catch {
      setError("Could not copy the link. Select and copy it below.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className={`${button} border border-sky-100 bg-sky-50 text-sky-800 hover:bg-sky-100`}
        >
          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          {tr("Subscribe to calendar")}
        </button>
      </DialogTrigger>
      <DialogContent closeLabel={tr("Close")} className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr("Your lessons in your calendar")}</DialogTitle>
          <DialogDescription>
            {tr(
              "Subscribe once to see your lesson schedule in Apple Calendar or another calendar app. Changes appear when your calendar refreshes.",
            )}
          </DialogDescription>
        </DialogHeader>
        {demoMode ? (
          <p className="text-sm leading-6 text-slate-600">
            {tr(
              "Live calendar subscriptions are available when you sign in to your student account.",
            )}
          </p>
        ) : (
          <div className="space-y-4">
            <p className="rounded-xl bg-sky-50 p-4 text-sm leading-6 text-sky-900">
              {tr(
                "This is a live, read-only subscription. Manage lesson changes in Aura. Your calendar controls how soon updates appear.",
              )}
            </p>
            {!ready && busy && (
              <p className="flex items-center gap-2 text-sm text-slate-500" role="status">
                <LoaderCircle className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                {tr("Loading calendar subscription…")}
              </p>
            )}
            {ready && !url && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void manage("enable")}
                className={`${button} w-full bg-slate-900 text-white hover:bg-slate-800`}
              >
                {busy && (
                  <LoaderCircle className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                )}
                {tr(busy ? "Enabling live feed…" : "Enable live feed")}
              </button>
            )}
            {ready && url && !confirmDisable && (
              <>
                <div className="grid gap-2 sm:grid-cols-2">
                  <a
                    href={url.replace(/^https?:/, "webcal:")}
                    referrerPolicy="no-referrer"
                    className={`${button} bg-slate-900 text-center text-white hover:bg-slate-800`}
                  >
                    <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {tr("Subscribe in Apple Calendar")}
                  </a>
                  <button
                    type="button"
                    onClick={() => void copy()}
                    className={`${button} border border-slate-200 text-slate-700 hover:bg-slate-50`}
                  >
                    {copied ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    )}
                    {tr(copied ? "Subscription link copied" : "Copy subscription link")}
                  </button>
                </div>
                <div className="space-y-2">
                  <label
                    htmlFor="calendar-subscription-url"
                    className="text-xs font-semibold text-slate-600"
                  >
                    {tr("Private subscription URL")}
                  </label>
                  <input
                    id="calendar-subscription-url"
                    readOnly
                    value={url}
                    onFocus={(event) => event.currentTarget.select()}
                    spellCheck={false}
                    autoComplete="off"
                    className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-base text-slate-600 focus:outline-none focus:ring-2 focus:ring-sky-600"
                  />
                  <p className="text-xs leading-5 text-slate-500">
                    {tr("Keep this link private. Anyone with it can view your lesson schedule.")}
                  </p>
                </div>
                <details className="rounded-xl border border-slate-200 p-3 text-sm text-slate-600">
                  <summary className="cursor-pointer font-semibold focus-visible:outline-sky-600">
                    {tr("Use another calendar app")}
                  </summary>
                  <div className="mt-3 space-y-2 leading-6">
                    <p>
                      {tr(
                        "Google Calendar: on a computer, choose Other calendars → From URL and paste the subscription link.",
                      )}
                    </p>
                    <p>
                      {tr(
                        "Outlook: choose Add calendar → Subscribe from web and paste the subscription link.",
                      )}
                    </p>
                    <p>
                      {tr(
                        "Choose a calendar subscription, not a file import. Updates can take several hours; Outlook may take over 24 hours.",
                      )}
                    </p>
                  </div>
                </details>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmDisable(true)}
                  className={`${button} text-slate-500 hover:bg-slate-100 hover:text-slate-800`}
                >
                  {tr("Disable live feed")}
                </button>
              </>
            )}
            {confirmDisable && (
              <div className="space-y-3 rounded-xl border border-rose-100 bg-rose-50 p-4">
                <p className="text-sm font-semibold text-slate-900">
                  {tr("Disable this calendar feed?")}
                </p>
                <p className="text-sm leading-6 text-slate-600">
                  {tr(
                    "This link will stop working. Events already saved in your calendar may remain. Enabling the feed again creates a new link that you will need to subscribe to.",
                  )}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void manage("revoke")}
                    className={`${button} bg-rose-700 text-white hover:bg-rose-800`}
                  >
                    {tr(busy ? "Disabling…" : "Disable live feed")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDisable(false)}
                    className={`${button} text-slate-700 hover:bg-white`}
                  >
                    {tr("Keep live feed")}
                  </button>
                </div>
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm leading-6 text-rose-700">
                {tr(error)}
              </p>
            )}
            {!ready && error && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setAttempt((value) => value + 1)}
                className={`${button} border border-slate-200 text-slate-700`}
              >
                {tr("Try again")}
              </button>
            )}
            {copied && (
              <span className="sr-only" role="status">
                {tr("Subscription link copied")}
              </span>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
