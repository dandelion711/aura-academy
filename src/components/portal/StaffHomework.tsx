import { WidgetBoundary } from "./WidgetBoundary";
import { usePortalI18n } from "@/i18n/PortalI18n";
import type { ClassRecord } from "@/lib/portal-data";
import type { HomeworkRecord, HomeworkStatus } from "@/lib/portal-workflows";
import { BackgroundRefreshNotice } from "./BackgroundRefreshNotice";
import { HomeworkTracker } from "./HomeworkTracker";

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
  return (
    <WidgetBoundary
      ready={hasLoaded}
      error={error}
      onRetry={onRetry}
      label="Homework"
      className={!hasLoaded ? "portal-card rounded-[26px] p-5 sm:p-6" : ""}
    >
      {error && hasLoaded && <BackgroundRefreshNotice error={error} onRetry={onRetry} />}
      {loading && hasLoaded && (
        <p role="status" className="mb-4 text-sm text-slate-600">
          {tr("Updating homework…")}
        </p>
      )}
      <HomeworkTracker {...tracker} />
    </WidgetBoundary>
  );
}
