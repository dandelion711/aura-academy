import { useInvitationPreference } from "@/hooks/use-invitation-preference";
import { useEffect, useId, useRef, useState } from "react";
import notificationMascot from "@/assets/mascot-notifications.png";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { Button } from "@/components/ui/button";

const preferenceKey = (userId: string) => `aura-notification-invitation:${userId}`;

export function NotificationInvitation({
  userId,
  busy,
  error,
  onAccept,
}: {
  userId: string;
  busy: boolean;
  error: string;
  onAccept: () => Promise<boolean>;
}) {
  const { tr } = usePortalI18n();
  const checkboxId = useId();
  const card = useRef<HTMLElement>(null);
  const { visible, setVisible, remember } = useInvitationPreference(preferenceKey(userId));
  const [dontAsk, setDontAsk] = useState(false);
  const [closing, setClosing] = useState(false);

  // CSS transitions retarget from the current frame, including dismissal during entry.
  useEffect(() => {
    if (!closing) return;
    // Fallback for missing transition events (background tabs or removed styles).
    const timer = window.setTimeout(() => setVisible(false), 200);
    return () => window.clearTimeout(timer);
  }, [closing, setVisible]);

  if (!visible) return null;
  return (
    <aside
      ref={card}
      className="pwa-notification-invite"
      data-closing={closing || undefined}
      onTransitionEnd={(event) => {
        if (closing && event.target === event.currentTarget && event.propertyName === "opacity")
          setVisible(false);
      }}
      aria-label={tr("Notification invitation")}
    >
      <div className="flex items-center gap-4">
        <img
          data-mascot-slot
          src={notificationMascot}
          alt=""
          aria-hidden="true"
          className="pwa-invite-mascot pointer-events-none select-none"
        />
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-2xl leading-tight">{tr("Stay in the loop")}</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {tr("Would you like to receive notifications from Aura on this device?")}
          </p>
        </div>
      </div>
      <label
        htmlFor={checkboxId}
        className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-sm text-muted-foreground"
      >
        <input
          id={checkboxId}
          type="checkbox"
          checked={dontAsk}
          onChange={(event) => setDontAsk(event.target.checked)}
          className="h-[18px] w-[18px] rounded accent-primary"
        />
        {tr("Don’t ask again")}
      </label>
      {error && (
        <p role="alert" className="mb-3 text-sm leading-5 text-destructive">
          {tr(error)}
        </p>
      )}
      <div className="mt-1 flex gap-3">
        <Button
          className="min-h-11 flex-1 rounded-xl"
          disabled={busy || closing}
          onClick={() => {
            // Call before any await/timer so Safari retains the user gesture.
            const accepted = onAccept();
            if (dontAsk) remember(dontAsk);
            void accepted.then((success) => {
              if (success) {
                remember(dontAsk);
                setClosing(true);
              }
            });
          }}
        >
          {tr(busy ? "Saving…" : "Yes")}
        </Button>
        <Button
          variant="outline"
          className="min-h-11 flex-1 rounded-xl"
          disabled={busy || closing}
          onClick={() => {
            remember(dontAsk);
            setClosing(true);
          }}
        >
          {tr("No")}
        </Button>
      </div>
    </aside>
  );
}
