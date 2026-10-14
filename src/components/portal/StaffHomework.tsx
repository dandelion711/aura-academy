import { usePortalI18n } from "@/i18n/PortalI18n";
import type { ClassRecord } from "@/lib/portal-data";
import type { HomeworkRecord, HomeworkStatus } from "@/lib/portal-workflows";
import { Button } from "@/components/ui/button";
import { BackgroundRefreshNotice } from "./BackgroundRefreshNotice";
import { HomeworkTracker } from "./HomeworkTracker";
import { PortalErrorMessage } from "./PortalErrorMessage";

export function StaffHomework({
  loading,
  hasLoaded,
  error,
  onRetry,
  ...tracker
}: {
  loading: boolean;
  hasLoaded: boolean;
  error: string;
  onRetry: () => void;
  classes: ClassRecord[];
  records: HomeworkRecord[];
  embedded?: boolean;
  onChange: (ids: string[], status: HomeworkStatus) => Promise<void>;
}) {
  const { tr } = usePortalI18n();
  if (!hasLoaded)
    return (
      <div className="portal-card rounded-[26px] p-5 sm:p-6" aria-busy={loading}>
        {error ? (
          <>
            <p role="alert" className="text-sm text-red-700">
              <PortalErrorMessage error={error} fallback="Could not load homework. Try again." />
            </p>
            <Button className="mt-4" onClick={onRetry}>
              {tr("Retry homework")}
            </Button>
          </>
        ) : (
          <>
            <p role="status" className="text-sm text-slate-600">
              {tr("Loading homework…")}
            </p>
            <div aria-hidden="true" className="mt-5 space-y-3">
              <div className="h-4 w-2/3 rounded bg-slate-100" />
              <div className="h-4 w-1/2 rounded bg-slate-100" />
            </div>
          </>
        )}
      </div>
    );
  return (
    <div aria-busy={loading}>
      {error && <BackgroundRefreshNotice error={error} onRetry={onRetry} />}
      {loading && (
        <p role="status" className="mb-4 text-sm text-slate-600">
          {tr("Updating homework…")}
        </p>
      )}
      <HomeworkTracker {...tracker} />
    </div>
  );
}
