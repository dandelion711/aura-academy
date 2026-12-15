import {
  GlassButton,
  GlassDialog,
  GlassInput,
  GlassModal,
  GlassSpinner,
} from "@/components/ui/portal-glass";
import { useEffect, useRef, useState } from "react";
import { CalendarPlus, Check, Copy, LoaderCircle } from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { usePortalAppearance } from "@/hooks/use-portal-appearance";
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
import { Button } from "@/components/ui/button";

const button =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60";

export function CalendarSubscription() {
  const { tr } = usePortalI18n();
  const { user, demoMode } = useAuth();
  const appearance = usePortalAppearance();
  const portalGlass = Boolean(user) && appearance === "glass";
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const requestId = useRef(0);
  const demoMessage =
    user?.role === "teacher"
      ? "Live calendar subscriptions are available when you sign in to your teacher account."
      : "Live calendar subscriptions are available when you sign in to your student account.";
  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      requestId.current += 1;
      setConfirmDisable(false);
    }
  };
  useEffect(() => {
    if (!open || demoMode) return;
    const id = ++requestId.current;
    setBusy(true);
    setReady(false);
    setError("");
    setCopied(false);
    setConfirmDisable(false);
    manageCalendarSubscription("status")
      .then((value) => {
        if (requestId.current === id) {
          setUrl(value);
          setReady(true);
        }
      })
      .catch(() => {
        if (requestId.current === id)
          setError("Could not load your calendar subscription. Try again.");
      })
      .finally(() => {
        if (requestId.current === id) setBusy(false);
      });
    return () => {
      requestId.current += 1;
    };
  }, [open, demoMode, attempt]);

  async function manage(action: "enable" | "revoke") {
    const id = ++requestId.current;
    setBusy(true);
    setError("");
    setCopied(false);
    try {
      const nextUrl = await manageCalendarSubscription(action);
      if (requestId.current !== id) return;
      setUrl(nextUrl);
      setConfirmDisable(false);
    } catch (error) {
      if (requestId.current !== id) return;
      setConfirmDisable(false);
      setError(
        error instanceof Error && error.message === "calendar_read_only"
          ? "You can’t change calendar settings in this view."
          : "Could not update your calendar subscription. Try again.",
      );
    } finally {
      if (requestId.current === id) setBusy(false);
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

  if (portalGlass) {
    return (
      <>
        <GlassButton
          type="button"
          size="md"
          icon={<CalendarPlus className="h-4 w-4" aria-hidden="true" />}
          onClick={() => setOpen(true)}
        >
          {tr("Subscribe to calendar")}
        </GlassButton>
        <GlassModal
          open={open}
          onOpenChange={handleOpenChange}
          role="dialog"
          size="lg"
          dismissible={!confirmDisable}
          className="aura-glass-overlay-modal aura-calendar-modal"
        >
          <GlassModal.Header>
            <GlassModal.Title>{tr("Your lessons in your calendar")}</GlassModal.Title>
            <GlassModal.Close aria-label={tr("Close")} data-side="far" />
          </GlassModal.Header>
          <GlassModal.Body className="aura-overlay-body">
            <p className="aura-overlay-description">
              {tr(
                "See your lessons in Apple Calendar, Google Calendar, or Outlook. This link is read-only and updates when your calendar refreshes.",
              )}
            </p>
            {demoMode ? (
              <p className="aura-overlay-muted text-sm leading-6">{tr(demoMessage)}</p>
            ) : (
              <div className="space-y-4">
                {!ready && busy && (
                  <div className="aura-overlay-loading" role="status">
                    <GlassSpinner size="md" aria-hidden="true" />
                    <span>{tr("Loading calendar subscription…")}</span>
                  </div>
                )}
                {ready && !url && (
                  <GlassButton
                    type="button"
                    variant="filled"
                    size="lg"
                    loading={busy}
                    disabled={busy}
                    className="w-full justify-center"
                    onClick={() => void manage("enable")}
                  >
                    {tr(busy ? "Enabling calendar subscription…" : "Enable calendar subscription")}
                  </GlassButton>
                )}
                {ready && url && (
                  <>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <a
                        href={url.replace(/^https?:/, "webcal:")}
                        referrerPolicy="no-referrer"
                        className="aura-glass-primary-link"
                      >
                        <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{tr("Add to calendar")}</span>
                      </a>
                      <GlassButton
                        type="button"
                        size="lg"
                        className="w-full justify-center"
                        icon={
                          copied ? (
                            <Check className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Copy className="h-4 w-4" aria-hidden="true" />
                          )
                        }
                        onClick={() => void copy()}
                      >
                        {tr(copied ? "Subscription link copied" : "Copy subscription link")}
                      </GlassButton>
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="calendar-subscription-url" className="aura-overlay-label">
                        {tr("Subscription link")}
                      </label>
                      <GlassInput
                        id="calendar-subscription-url"
                        readOnly
                        size="lg"
                        value={url}
                        onFocus={(event) => event.currentTarget.select()}
                        spellCheck={false}
                        autoComplete="off"
                        className="aura-overlay-input"
                      />
                      <p className="aura-overlay-hint">
                        {tr(
                          "Keep this link private. Anyone with it can view your lesson schedule.",
                        )}
                      </p>
                    </div>
                    <details className="aura-overlay-details">
                      <summary className="aura-overlay-details-summary">
                        {tr("Use another calendar app")}
                      </summary>
                      <div className="mt-3 space-y-2 text-sm leading-6">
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
                    <GlassButton
                      type="button"
                      size="md"
                      destructive
                      disabled={busy}
                      onClick={() => setConfirmDisable(true)}
                    >
                      {tr("Disable calendar subscription")}
                    </GlassButton>
                  </>
                )}
                {error && (
                  <p role="alert" className="aura-overlay-error">
                    {tr(error)}
                  </p>
                )}
                {!ready && error && (
                  <GlassButton
                    type="button"
                    size="md"
                    disabled={busy}
                    onClick={() => setAttempt((value) => value + 1)}
                  >
                    {tr("Try again")}
                  </GlassButton>
                )}
                {copied && (
                  <span className="sr-only" role="status">
                    {tr("Subscription link copied")}
                  </span>
                )}
              </div>
            )}
          </GlassModal.Body>
        </GlassModal>
        <GlassDialog
          open={open && confirmDisable}
          onOpenChange={(nextOpen) => {
            if (!nextOpen && !busy) setConfirmDisable(false);
          }}
          role="dialog"
          dismissible={!busy}
          className="aura-glass-overlay-dialog"
          title={tr("Disable calendar subscription?")}
          description={tr(
            "This link will stop working, though saved events may stay in your calendar. Re-enabling creates a new link you’ll need to add again.",
          )}
          actions={
            <>
              <GlassButton
                type="button"
                size="md"
                disabled={busy}
                onClick={() => setConfirmDisable(false)}
              >
                {tr("Keep subscription")}
              </GlassButton>
              <GlassButton
                type="button"
                variant="filled"
                destructive
                size="md"
                loading={busy}
                disabled={busy}
                onClick={() => void manage("revoke")}
              >
                {tr(busy ? "Disabling…" : "Disable calendar subscription")}
              </GlassButton>
            </>
          }
        />
      </>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="min-h-11 rounded-xl">
          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          {tr("Subscribe to calendar")}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={tr("Close")} className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr("Your lessons in your calendar")}</DialogTitle>
          <DialogDescription>
            {tr(
              "See your lessons in Apple Calendar, Google Calendar, or Outlook. This link is read-only and updates when your calendar refreshes.",
            )}
          </DialogDescription>
        </DialogHeader>
        {demoMode ? (
          <p className="text-sm leading-6 text-slate-600">{tr(demoMessage)}</p>
        ) : (
          <div className="space-y-4">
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
                className={`${button} w-full bg-primary text-primary-foreground hover:bg-primary/90`}
              >
                {busy && (
                  <LoaderCircle className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                )}
                {tr(busy ? "Enabling calendar subscription…" : "Enable calendar subscription")}
              </button>
            )}
            {ready && url && !confirmDisable && (
              <>
                <div className="grid gap-2 sm:grid-cols-2">
                  <a
                    href={url.replace(/^https?:/, "webcal:")}
                    referrerPolicy="no-referrer"
                    className={`${button} bg-primary text-center text-primary-foreground hover:bg-primary/90`}
                  >
                    <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {tr("Add to calendar")}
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
                    {tr("Subscription link")}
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
                  {tr("Disable calendar subscription")}
                </button>
              </>
            )}
            {confirmDisable && (
              <div className="space-y-3 rounded-xl border border-rose-100 bg-rose-50 p-4">
                <p className="text-sm font-semibold text-slate-900">
                  {tr("Disable calendar subscription?")}
                </p>
                <p className="text-sm leading-6 text-slate-600">
                  {tr(
                    "This link will stop working, though saved events may stay in your calendar. Re-enabling creates a new link you’ll need to add again.",
                  )}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void manage("revoke")}
                    className={`${button} bg-rose-700 text-white hover:bg-rose-800`}
                  >
                    {tr(busy ? "Disabling…" : "Disable calendar subscription")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDisable(false)}
                    className={`${button} text-slate-700 hover:bg-white`}
                  >
                    {tr("Keep subscription")}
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
