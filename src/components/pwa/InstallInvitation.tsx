import { useEffect, useId, useState } from "react";
import homeScreenMascot from "@/assets/mascot-home-screen-432.webp";
import homeScreenMascot2x from "@/assets/mascot-home-screen-864.webp";
import homeScreenMascot3x from "@/assets/mascot-home-screen-1296.webp";
import { usePortalI18n } from "@/i18n/PortalI18n";
import type { InstallResult } from "@/lib/pwa-install";
import { Button } from "@/components/ui/button";

const preferenceKey = (userId: string) => `aura-install-invitation:${userId}`;

export function InstallInvitation({
  userId,
  onAdd,
}: {
  userId: string;
  onAdd: () => Promise<InstallResult | "guided">;
}) {
  const { tr } = usePortalI18n();
  const titleId = useId();
  const checkboxId = useId();
  const [visible, setVisible] = useState(false);
  const [dontShow, setDontShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    try {
      if (
        localStorage.getItem(preferenceKey(userId)) === "never" ||
        sessionStorage.getItem(preferenceKey(userId)) === "later"
      )
        return;
    } catch {
      /* Dismissal still works when browser storage is unavailable. */
    }
    const timer = window.setTimeout(() => setVisible(true), 1500);
    return () => window.clearTimeout(timer);
  }, [userId]);

  const remember = () => {
    try {
      if (dontShow) localStorage.setItem(preferenceKey(userId), "never");
      sessionStorage.setItem(preferenceKey(userId), "later");
    } catch {
      /* Keep the choice usable without browser storage. */
    }
  };

  const dismiss = () => {
    remember();
    setVisible(false);
  };

  if (!visible) return null;
  return (
    <aside
      className="pwa-install-invite"
      aria-labelledby={titleId}
      aria-busy={busy}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !busy) dismiss();
      }}
    >
      <img
        src={homeScreenMascot}
        srcSet={`${homeScreenMascot} 432w, ${homeScreenMascot2x} 864w, ${homeScreenMascot3x} 1296w`}
        sizes="(max-width: 464px) calc(100vw - 2rem - env(safe-area-inset-left) - env(safe-area-inset-right)), 27rem"
        decoding="async"
        alt=""
        aria-hidden="true"
        width={432}
        height={144}
        className="pwa-install-invite-image pointer-events-none select-none"
      />
      <div className="pwa-install-invite-content">
        <h2 id={titleId} className="font-serif text-2xl leading-tight">
          {tr("Add Aura to Home Screen")}
        </h2>
        <label
          htmlFor={checkboxId}
          className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-sm text-muted-foreground"
        >
          <input
            id={checkboxId}
            type="checkbox"
            checked={dontShow}
            disabled={busy}
            onChange={(event) => setDontShow(event.target.checked)}
            className="h-[18px] w-[18px] shrink-0 rounded accent-[#173c5a]"
          />
          {tr("Don’t show again")}
        </label>
        {error && (
          <p role="alert" className="mb-3 text-sm leading-5 text-destructive">
            {tr("Installation could not be started. Please try again.")}
          </p>
        )}
        <div className="mt-1 flex gap-3">
          <Button
            className="min-h-11 flex-1 rounded-xl"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(false);
              try {
                // Invoke synchronously from the click to preserve the install gesture.
                const result = await onAdd();
                if (result === "accepted" || result === "guided") dismiss();
              } catch {
                setError(true);
              } finally {
                setBusy(false);
              }
            }}
          >
            {tr(busy ? "Opening installer…" : "Add")}
          </Button>
          <Button
            variant="outline"
            className="min-h-11 flex-1 rounded-xl"
            disabled={busy}
            onClick={dismiss}
          >
            {tr("Not now")}
          </Button>
        </div>
      </div>
    </aside>
  );
}
