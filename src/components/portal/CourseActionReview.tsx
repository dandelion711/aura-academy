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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { isHistoricalCorrectionError } from "@/lib/course-platform/drafts";

export function useCourseActionReview(onSaved: () => void, snapshot?: CoursePortalSnapshot | null) {
  const { tr, intlLocale } = usePortalI18n();
  const { user } = useAuth();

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
  const dialog = (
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
          <DialogDescription>
            {tr("Check the lesson and attendance changes before saving.")}
          </DialogDescription>
        </DialogHeader>
        {busy && !review && (
          <p className="text-sm text-slate-500">{tr("Preparing your review…")}</p>
        )}
        {error && (
          <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
            <PortalErrorMessage
              error={error}
              fallback="Could not complete this action. Try again."
            />
          </div>
        )}
        {historical && !review && (
          <div className="space-y-3">
            <p className="text-sm">
              {tr(
                "This lesson has already started. Reviewing this correction can change attendance and tuition charges. Closed financial periods remain protected.",
              )}
            </p>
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
          </div>
        )}
        {review && (
          <div className="space-y-4">
            {commands.filter((c) => c.type === "session.attendance").length > 0 && (
              <p className="text-sm">
                {tr("Update")} {commands.filter((c) => c.type === "session.attendance").length}{" "}
                {tr(
                  "attendance marks. Excusal releases eligibility for this lesson’s charge; package and subscription rules still apply.",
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
              <div key={l.id} className="rounded-xl bg-sky-50 p-3 text-sm">
                <p>
                  {new Date(l.after.startsAt).toLocaleString(intlLocale, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}{" "}
                  · {l.after.minutes} {tr("min")}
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
                  <p className="mt-1 capitalize">
                    {tr(l.before?.status ?? "New lesson")} → {tr(l.after.status)}
                  </p>
                )}
              </div>
            ))}
            {commands.some((c) => c.type === "session.cancel_replace") && (
              <p className="text-sm text-slate-500">
                {tr(
                  "The cancelled lesson stays in your history. Its purchase carries to the replacement; other scheduled lessons keep their dates.",
                )}
              </p>
            )}
            {commands.some((c) => c.type === "session.cancel") && (
              <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
                {tr(
                  user?.role === "admin"
                    ? "The lesson will remain in your history as cancelled. No replacement will be added. Review the effects on student charges and teacher earnings before saving."
                    : "The lesson will remain in your history as cancelled. No replacement will be added. Student charges and teacher earnings may change. This preview does not show financial amounts. Check the payment terms before saving.",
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
              .filter((c) => ["session.cancel", "session.reschedule"].includes(c.type))
              .map((command) => (
                <p key={command.id} className="text-sm text-slate-600">
                  {tr("Reason")}: {command.reason}
                </p>
              ))}
            {user?.role === "admin" && <CourseReviewFinance review={review} snapshot={snapshot} />}
            {review.issues.length > 0 && (
              <label className="block rounded-xl bg-amber-50 p-3 text-sm">
                {review.issues.map((issue) => (
                  <p key={issue}>{issue}</p>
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
            <Button
              className={`h-11 rounded-full ${commands.some((command) => command.type === "session.cancel") ? "bg-red-700 hover:bg-red-800" : ""}`}
              disabled={busy || (review.issues.length > 0 && !acknowledged)}
              onClick={async () => {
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
                  setError(e instanceof Error ? e.message : "Could not save changes");
                  setReview(null);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? tr("Saving…") : tr("Confirm changes")}
            </Button>
          </div>
        )}
        {!review && !historical && !busy && (
          <Button onClick={() => void prepare(commands)}>{tr("Review again")}</Button>
        )}
        <Button variant="outline" disabled={busy} onClick={close}>
          {tr("Cancel")}
        </Button>
      </DialogContent>
    </Dialog>
  );
  return { run, dialog };
}
