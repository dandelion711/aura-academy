import { usePortalI18n } from "@/i18n/PortalI18n";
import { Button } from "@/components/ui/button";

export function BackgroundRefreshNotice({
  error,
  onRetry,
}: {
  error: string;
  onRetry: () => void;
}) {
  const { tr } = usePortalI18n();
  return (
    <div
      role="status"
      className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"
    >
      <p>{tr("Could not refresh. Previously loaded information is still available.")}</p>
      <p className="mt-1 break-words text-xs">{tr(error)}</p>
      <Button variant="ghost" size="sm" className="mt-2" onClick={onRetry}>
        {tr("Retry")}
      </Button>
    </div>
  );
}
