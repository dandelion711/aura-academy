import { PortalErrorMessage } from "@/components/portal/PortalErrorMessage";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { useEffect, useRef, useState } from "react";
import {
  applyCourses,
  reviewCourses,
  type Review,
  type CoursePortalSnapshot,
} from "@/lib/course-platform/api";
import { useAuth } from "@/context/AuthProvider";
import { CourseReviewFinance } from "./CourseReviewFinance";
import type { Command } from "@/lib/course-platform/domain";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { GlassButton, GlassModal, GlassSpinner } from "@/components/ui/portal-glass";
import { isHistoricalCorrectionError } from "@/lib/course-platform/drafts";
import { useStudentGlass } from "./StudentPortalShared";

const sessionStatusLabels: Record<string, string> = {
  planned: "Scheduled",
  delivered: "Completed",
  cancelled: "Cancelled",
  awaiting_confirmation: "Awaiting confirmation",
};

export function useCourseActionReview(onSaved: () => void, snapshot?: CoursePortalSnapshot | null) {
  const { tr, intlLocale, number } = usePortalI18n();
  const { user } = useAuth();
  const glass = useStudentGlass();

  const pending = useRef<{ resolve: () => void; reject: (error: Error) => void } | null>(null);
  const [commands, setCommands] = useState<Command[]>([]);
  const [review, setReview] = useState<Review | null>(null);
  const [historical, setHistorical] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const close = () => {
    pending.current?.reject(new Error(tr("Changes were not saved")));
    pending.current = null;
    setCommands([]);
    setReview(null);
  };
  useEffect(
    () => () => {
      pending.current?.reject(new Error("The page was closed before saving"));
    },
    [],
  );
  const prepare = async (next: Command[]) => {
    setBusy(true);
    setError("");
    setReview(null);
    setAcknowledged(false);
    try {
      setReview(await reviewCourses(next));
      setHistorical(false);
    } catch (e) {
      if (isHistoricalCorrectionError(e)) setHistorical(true);
      else setError(e instanceof Error ? e.message : tr("Could not review changes"));
    } finally {
      setBusy(false);
    }
  };
  const run = (next: Command[]) => {
    if (pending.current) return Promise.reject(new Error(tr("Finish the current review first")));
    setCommands(next);
    setHistorical(false);
    void prepare(next);
    return new Promise<void>((resolve, reject) => {
      pending.current = { resolve, reject };
    });
  };
  const isDestructiveCancel = commands.some((command) => command.type === "session.cancel");
  const applyReview = async () => {
    if (!review) return;
    setBusy(true);
    setError("");
    try {
      await applyCourses(commands, review.token, acknowledged);
      pending.current?.resolve();
      pending.current = null;
      setCommands([]);
      setReview(null);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Could not save changes"));
      setReview(null);
    } finally {
      setBusy(false);
    }
  };
  const body = (
    <>
      {busy &&
        !review &&
        (glass ? (
          <div role="status" className="aura-overlay-loading">
            <GlassSpinner size="sm" aria-hidden="true" />
            <span>{tr("Preparing your review…")}</span>
          </div>
        ) : (
          <p className="text-sm text-slate-500">{tr("Preparing your review…")}</p>
        ))}
      {error && (
        <div
          role="alert"
          className={
            glass ? "aura-evaluation-error" : "rounded-xl bg-red-50 p-3 text-sm text-red-700"
          }
        >
          <PortalErrorMessage error={error} fallback="Could not complete this action. Try again." />
        </div>
      )}
      {historical && !review && (
        <div className="space-y-3">
          <p className="text-sm">
            {tr(
              "This lesson has already started. Saving a correction may change attendance and tuition charges, while closed financial periods stay locked.",
            )}
          </p>
          {glass ? (
            <GlassButton
              type="button"
              variant="filled"
              disabled={busy}
              onClick={() => {
                const next = commands.map((c) => ({ ...c, data: { ...c.data, historical: true } }));
                setCommands(next);
                void prepare(next);
              }}
            >
              {tr("Review historical correction")}
            </GlassButton>
          ) : (
            <Button
              disabled={busy}
              onClick={() => {
                const next = commands.map((c) => ({ ...c, data: { ...c.data, historical: true } }));
                setCommands(next);
                void prepare(next);
              }}
            >
              {tr("Review historical correction")}
            </Button>
          )}
        </div>
      )}
      {review && (
        <div className="space-y-4">
          {commands.filter((c) => c.type === "session.attendance").length > 0 && (
            <p className="text-sm">
              {tr(
                "Updating attendance marks ({value0}). Excused lessons are not charged individually, though package and subscription rules still apply.",
                {
                  value0: number(commands.filter((c) => c.type === "session.attendance").length),
                },
              )}
            </p>
          )}
          <ul className="space-y-1 text-sm">
            {commands
              .filter((c) => c.type === "session.attendance")
              .map((c) => (
                <li key={c.id}>{c.reason}</li>
              ))}
          </ul>
          <p className="text-xs text-slate-500">
            {tr("Times shown in")} {Intl.DateTimeFormat().resolvedOptions().timeZone}.
          </p>
          {review.lessons.map((l) => (
            <div
              key={l.id}
              className={
                glass
                  ? "rounded-xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-3 text-sm"
                  : "rounded-xl bg-sky-50 p-3 text-sm"
              }
            >
              <p>
                {new Date(l.after.startsAt).toLocaleString(intlLocale, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}{" "}
                · {l.after.minutes} {tr("min")}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {tr("Cohort timezone:")} {l.after.timezone}
              </p>
              {l.before && l.before.startsAt !== l.after.startsAt && (
                <p className="mt-1 text-slate-600">
                  {tr("Previously:")}{" "}
                  {new Date(l.before.startsAt).toLocaleString(intlLocale, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </p>
              )}
              {l.before?.status !== l.after.status && (
                <p className="mt-1">
                  {tr(
                    l.before?.status
                      ? (sessionStatusLabels[l.before.status] ?? l.before.status)
                      : "New lesson",
                  )}{" "}
                  → {tr(sessionStatusLabels[l.after.status] ?? l.after.status)}
                </p>
              )}
            </div>
          ))}
          {commands.some((c) => ["session.cancel", "session.cancel_replace"].includes(c.type)) && (
            <p className="text-sm text-slate-500">
              {tr(
                "The cancelled lesson stays in history. Its payment applies to the replacement lesson, and other lessons keep their dates.",
              )}
            </p>
          )}
          {commands.some((c) => c.type === "session.reschedule") && (
            <p className="text-sm text-slate-600">
              {tr(
                "Only this lesson moves. Its attendance and history are kept; other lessons keep their dates.",
              )}
            </p>
          )}
          {commands
            .filter((c) =>
              ["session.cancel", "session.cancel_replace", "session.reschedule"].includes(c.type),
            )
            .map((command) => (
              <p key={command.id} className="text-sm text-slate-600">
                {tr("Reason")}: {command.reason}
              </p>
            ))}
          {user?.role === "admin" && <CourseReviewFinance review={review} snapshot={snapshot} />}
          {review.issues.length > 0 && (
            <label
              className={
                glass
                  ? "block rounded-xl border border-amber-500/25 bg-amber-500/12 p-3 text-sm text-[var(--lg-foreground)]"
                  : "block rounded-xl bg-amber-50 p-3 text-sm"
              }
            >
              {review.issues.map((issue) => (
                <p key={issue}>{tr(issue)}</p>
              ))}
              <span className="mt-3 flex gap-2">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                />
                {tr("I have reviewed these warnings.")}
              </span>
            </label>
          )}
          {!glass && (
            <Button
              className={`h-11 rounded-full ${isDestructiveCancel ? "bg-red-700 hover:bg-red-800" : ""}`}
              disabled={busy || (review.issues.length > 0 && !acknowledged)}
              onClick={() => void applyReview()}
            >
              {busy ? tr("Saving…") : tr("Confirm changes")}
            </Button>
          )}
        </div>
      )}
      {!glass && !review && !historical && !busy && (
        <Button onClick={() => void prepare(commands)}>{tr("Review again")}</Button>
      )}
      {!glass && (
        <Button variant="outline" disabled={busy} onClick={close}>
          {tr("Cancel")}
        </Button>
      )}
    </>
  );
  const dialog = glass ? (
    <GlassModal
      open={commands.length > 0}
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
      role="dialog"
      size="lg"
      dismissible={!busy}
      className="aura-glass-overlay-modal aura-evaluation-modal"
    >
      <GlassModal.Header>
        <GlassModal.Title>{tr("Review lesson changes")}</GlassModal.Title>
        <GlassModal.Close aria-label={tr("Close")} data-side="far" disabled={busy} />
      </GlassModal.Header>
      <GlassModal.Body className="aura-overlay-body">{body}</GlassModal.Body>
      <GlassModal.Footer>
        <GlassButton type="button" className="min-h-11" disabled={busy} onClick={close}>
          {tr("Cancel")}
        </GlassButton>
        {review ? (
          <GlassButton
            type="button"
            variant="filled"
            destructive={isDestructiveCancel}
            className="min-h-11"
            loading={busy}
            disabled={busy || (review.issues.length > 0 && !acknowledged)}
            onClick={() => void applyReview()}
          >
            {busy ? tr("Saving…") : tr("Confirm changes")}
          </GlassButton>
        ) : (
          !historical &&
          !busy && (
            <GlassButton
              type="button"
              variant="filled"
              className="min-h-11"
              onClick={() => void prepare(commands)}
            >
              {tr("Review again")}
            </GlassButton>
          )
        )}
      </GlassModal.Footer>
    </GlassModal>
  ) : (
    <Dialog
      open={commands.length > 0}
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent
        closeLabel={tr("Close")}
        className="max-h-[85vh] overflow-y-auto rounded-3xl sm:max-w-xl"
      >
        <DialogHeader>
          <DialogTitle>{tr("Review lesson changes")}</DialogTitle>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
  return { run, dialog };
}
