import { usePortalI18n } from "@/i18n/PortalI18n";
import { portalErrorPresentation } from "@/i18n/portal-messages";

export function PortalErrorMessage({ error, fallback }: { error: string; fallback?: string }) {
  const { locale, tr } = usePortalI18n();
  const { message, details } = portalErrorPresentation(locale, error, fallback);
  return (
    <>
      <span>{message}</span>
      {details && (
        <details className="mt-2 break-words text-xs font-normal">
          <summary className="cursor-pointer">{tr("Technical details")}</summary>
          <p className="mt-1 whitespace-pre-wrap">{details}</p>
        </details>
      )}
    </>
  );
}
