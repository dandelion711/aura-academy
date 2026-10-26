import { lazy, Suspense } from "react";
import { WifiOff } from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { usePwa } from "@/context/PwaProvider";
import { useLocale } from "@/i18n/LocaleProvider";
import { shellMessages } from "@/i18n/shell-messages";

const PwaUi = lazy(() => import("./PwaUi").then((module) => ({ default: module.PwaUi })));

/** Keep offline feedback available while loading dialogs only when needed. */
export function PwaUiLoader() {
  const { user } = useAuth();
  const { locale } = useLocale();
  const { online, settingsOpen, notificationLink } = usePwa();
  return (
    <>
      <div className="pwa-notices" aria-label={shellMessages["App status"][locale]}>
        {!online && (
          <div role="status" className="pwa-notice">
            <WifiOff aria-hidden="true" className="h-5 w-5 shrink-0" />
            <p className="text-sm">
              {shellMessages["You’re offline. Changes need a connection."][locale]}
            </p>
          </div>
        )}
      </div>
      {(user || settingsOpen || notificationLink) && (
        <Suspense fallback={null}>
          <PwaUi />
        </Suspense>
      )}
    </>
  );
}
