import { useEffect, useId, useRef, useState } from "react";
import notificationMascot from "@/assets/mascot-notifications.png";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { Button } from "@/components/ui/button";
import { gsap, useGSAP } from "@/lib/motion";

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
  const [visible, setVisible] = useState(false);
  const [dontAsk, setDontAsk] = useState(false);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    try {
      if (
        localStorage.getItem(preferenceKey(userId)) === "never" ||
        sessionStorage.getItem(preferenceKey(userId)) === "later"
      )
        return;
    } catch {
      /* Storage may be disabled; dismissing still works for this visit. */
    }
    // Let the Overview settle before offering a choice. Never open an OS prompt here.
    const timer = window.setTimeout(() => setVisible(true), 1500);
    return () => window.clearTimeout(timer);
  }, [userId]);

  useGSAP(
    () => {
      if (!visible || !card.current) return;
      const media = gsap.matchMedia();
      media.add(
        {
          motion: "(prefers-reduced-motion: no-preference)",
          reduced: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const reduced = Boolean(context.conditions?.reduced);
          if (closing) {
            gsap.to(card.current, {
              opacity: 0,
              ...(reduced ? {} : { y: 12 }),
              duration: reduced ? 0 : 0.18,
              ease: "power2.in",
              onComplete: () => setVisible(false),
            });
          } else {
            gsap.fromTo(
              card.current,
              { opacity: reduced ? 1 : 0, ...(reduced ? {} : { y: 20 }) },
              {
                opacity: 1,
                ...(reduced ? {} : { y: 0 }),
                duration: reduced ? 0 : 0.42,
                ease: "power3.out",
                clearProps: "transform,opacity",
              },
            );
          }
        },
      );
      return () => media.revert();
    },
    { scope: card, dependencies: [visible, closing], revertOnUpdate: true },
  );

  const remember = () => {
    try {
      if (dontAsk) localStorage.setItem(preferenceKey(userId), "never");
      sessionStorage.setItem(preferenceKey(userId), "later");
    } catch {
      /* Keep the choice usable without browser storage. */
    }
  };

  if (!visible) return null;
  return (
    <aside
      ref={card}
      className="pwa-notification-invite"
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
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {tr("Would you like to receive notifications from Aura on this device?")}
          </p>
        </div>
      </div>
      <label
        htmlFor={checkboxId}
        className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-sm text-slate-600"
      >
        <input
          id={checkboxId}
          type="checkbox"
          checked={dontAsk}
          onChange={(event) => setDontAsk(event.target.checked)}
          className="h-[18px] w-[18px] rounded accent-[#173c5a]"
        />
        {tr("Don’t ask again")}
      </label>
      {error && (
        <p role="alert" className="mb-3 text-sm leading-5 text-red-700">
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
            if (dontAsk) remember();
            void accepted.then((success) => {
              if (success) {
                remember();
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
            remember();
            setClosing(true);
          }}
        >
          {tr("No")}
        </Button>
      </div>
    </aside>
  );
}
