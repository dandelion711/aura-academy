import type { ComponentProps } from "react";
import logo144 from "@/assets/aura-university-logo-144.webp";
import logo288 from "@/assets/aura-university-logo-288.webp";
import logo432 from "@/assets/aura-university-logo-432.webp";
import logo720 from "@/assets/aura-university-logo-720.webp";

/** Preserve the brand artwork and its aspect ratio at each display density. */
export function AuraLogo({
  sizes = "144px",
  alt = "Aura",
  ...props
}: Omit<ComponentProps<"img">, "src" | "srcSet">) {
  return (
    <img
      src={logo432}
      srcSet={`${logo144} 144w, ${logo288} 288w, ${logo432} 432w, ${logo720} 720w`}
      sizes={sizes}
      width={720}
      height={355}
      alt={alt}
      {...props}
    />
  );
}
