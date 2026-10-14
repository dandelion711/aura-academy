import mascot176 from "@/assets/mascot-loading-176.webp";
import mascot256 from "@/assets/mascot-loading-256.webp";
import mascot384 from "@/assets/mascot-loading-384.webp";
import mascotPng from "@/assets/mascot-loading-256.png";
import { LoadingShine } from "./loading-shine";

/** Full-screen startup mascot and its restrained illuminated edge. */
export function WidgetUnlockMark() {
  return (
    <span className="widget-unlock-mark" data-variant="startup" aria-hidden="true">
      <span className="widget-unlock-aura" />
      <span className="widget-unlock-lens">
        <picture className="widget-unlock-artwork">
          <source
            type="image/webp"
            srcSet={`${mascot176} 176w, ${mascot256} 256w, ${mascot384} 384w`}
            sizes="128px"
          />
          <img
            src={mascotPng}
            alt=""
            width="256"
            height="256"
            loading="eager"
            decoding="async"
            fetchPriority="high"
          />
        </picture>
        <span className="widget-unlock-light-sweep" />
        <LoadingShine />
      </span>
    </span>
  );
}
