import { lazy, Suspense, type ComponentProps, type CSSProperties } from "react";
import type { Menu } from "glisse";
import { usePortalMaterialEnabled } from "@/hooks/use-portal-appearance";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./dropdown-menu";
import { cn } from "@/lib/utils";
import "./portal-glass.css";

const MaterialMenu = lazy(() =>
  import("./portal-glass-material").then((module) => ({ default: module.MaterialMenu })),
);

export type PortalActionMenuProps = ComponentProps<typeof Menu> & { width?: number };

export function PortalActionMenu({ width = 200, className, ...props }: PortalActionMenuProps) {
  const enabled = usePortalMaterialEnabled();
  const classes = cn("aura-action-menu aura-glass", className);
  const style = { "--aura-menu-width": `${width}px`, ...props.style } as CSSProperties;
  const fallback = (
    <div className={classes} style={style}>
      <DropdownMenu>
        <DropdownMenuTrigger className="aura-action-menu-fallback" aria-label={props["aria-label"]}>
          {props.icon}
        </DropdownMenuTrigger>
        <DropdownMenuContent align={props.align}>
          {props.items.map((item, index) =>
            item === "separator" ? (
              <DropdownMenuSeparator key={index} />
            ) : (
              <DropdownMenuItem key={index} disabled={item.disabled} onSelect={item.onSelect}>
                {item.icon}
                {item.label}
              </DropdownMenuItem>
            ),
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
  if (!enabled) return fallback;
  return (
    <Suspense fallback={fallback}>
      <MaterialMenu {...props} className={classes} style={style} />
    </Suspense>
  );
}
