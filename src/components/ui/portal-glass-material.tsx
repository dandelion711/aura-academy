import {
  Children,
  forwardRef,
  isValidElement,
  useEffect,
  useImperativeHandle,
  useRef,
  type ComponentProps,
  type Context,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import {
  Button,
  ContextMenu,
  Dialog,
  Input,
  Menu,
  Modal,
  Progress,
  SearchField,
  SegmentedControl,
  Select,
  Sheet,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSeparator,
  SidebarTrigger,
  Spinner,
  Switch,
  TabBar,
  Toolbar,
  ToolbarTitle,
  useSidebar,
  type ButtonProps,
  type ContextMenuProps,
  type DialogProps,
  type GlassProps,
  type InputProps,
  type ModalProps,
  type ProgressProps,
  type SearchFieldProps,
  type SegmentedControlProps,
  type SelectProps,
  type SheetProps,
  type SidebarContextValue,
  type SidebarGroupProps,
  type SidebarMenuButtonProps,
  type SidebarMenuItemProps,
  type SidebarProps,
  type SidebarProviderProps,
  type SpinnerProps,
  type SwitchProps,
  type TabBarProps,
  type ToolbarProps,
  type ToolbarTitleProps,
} from "glisse";
import "glisse/styles.css";
import { GlassPanel } from "./glass-panel";

const MODAL_PART_SYMBOL = Symbol.for("aura.glassModalPart");

export const MaterialButton = forwardRef<HTMLButtonElement, ButtonProps>(function MaterialButton(
  { className, ...props },
  forwardedRef,
) {
  const root = useRef<HTMLButtonElement>(null);
  useImperativeHandle(forwardedRef, () => root.current!);
  useEffect(() => {
    const button = root.current;
    if (!button || !button.matches(".student-location-control")) return;
    // The navigation island moves as a single unit when its back control is pressed.
    const island = button.closest<HTMLElement>(".student-location-capsule");
    if (!island) return;
    const paint = () => {
      island.style.scale = button.style.scale;
      island.style.translate = button.style.translate;
    };
    const observer = new MutationObserver(paint);
    observer.observe(button, { attributes: true, attributeFilter: ["style"] });
    paint();
    return () => {
      observer.disconnect();
      island.style.removeProperty("scale");
      island.style.removeProperty("translate");
    };
  }, []);
  return <Button ref={root} {...props} className={className} />;
});

export const MaterialSurface = forwardRef<HTMLDivElement, GlassProps & { eager?: boolean }>(
  function MaterialSurface(props, ref) {
    return <GlassPanel ref={ref} {...props} />;
  },
);

// Glisse 1.0.0 owns the trigger, native .lg-menu-surface Liquid Glass refraction/rim,
// shape morph, focus restoration and menu gestures. Add the portal's viewport bounds,
// scroll dismissal and keyboard trigger entry affordances.
export function MaterialMenu(props: ComponentProps<typeof Menu>) {
  const root = useRef<HTMLDivElement>(null);
  const openedScroll = useRef<{ x: number; y: number } | null>(null);
  const measureRef = useRef<() => void>(() => {});
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      const available = props.align === "start" ? innerWidth - rect.left - 12 : rect.right - 12;
      element.style.setProperty("--aura-menu-available-width", `${Math.max(44, available)}px`);
      element.style.setProperty(
        "--aura-menu-max-height",
        `${Math.max(44, innerHeight - rect.top - 12)}px`,
      );
    };
    measureRef.current = measure;
    measure();
    const dismiss = (event: Event) => {
      if (event.target instanceof Element && event.target.closest(".lg-menu-card")) return;
      // Ignore deferred document/window scroll events fired after pre-click scroll-into-view when scroll position did not change.
      if (
        event.type === "scroll" &&
        event.isTrusted &&
        (event.target === document ||
          event.target === window ||
          event.target === document.documentElement) &&
        openedScroll.current &&
        window.scrollX === openedScroll.current.x &&
        window.scrollY === openedScroll.current.y
      ) {
        return;
      }
      if (element.querySelector('.lg-menu-card[data-phase="open"]')) {
        element.querySelector<HTMLButtonElement>(":scope > .lg-menu > button")?.click();
      }
    };
    window.addEventListener("scroll", dismiss, { capture: true, passive: true });
    window.addEventListener("resize", dismiss);
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("resize", measure);
    };
  }, [props.align]);
  return (
    <div
      ref={root}
      className={props.className}
      style={props.style}
      onClickCapture={(event) => {
        const trigger = root.current?.querySelector<HTMLButtonElement>(
          ":scope > .lg-menu > button",
        );
        if (trigger && event.target instanceof Node && trigger.contains(event.target)) {
          openedScroll.current = { x: window.scrollX, y: window.scrollY };
          measureRef.current();
        }
      }}
      onPointerDownCapture={(event) => {
        // Let a long menu scroll natively on touch; pointer clicks still select.
        if (event.pointerType === "touch" && (event.target as Element).closest(".lg-menu-card")) {
          event.stopPropagation();
        }
      }}
      onKeyDownCapture={(event) => {
        const trigger = root.current?.querySelector<HTMLButtonElement>(
          ":scope > .lg-menu > button",
        );
        if (!trigger) return;
        if (event.target === trigger && ["ArrowDown", "ArrowUp"].includes(event.key)) {
          event.preventDefault();
          trigger.click();
          if (event.key === "ArrowUp")
            requestAnimationFrame(() => {
              const rows = root.current?.querySelectorAll<HTMLButtonElement>(
                '.lg-menu-card:not([data-phase="ahead"]) .lg-menu-item:not(:disabled)',
              );
              rows?.[rows.length - 1]?.focus();
            });
          return;
        }
        if (!(event.target as Element).closest(".lg-menu-card")) return;
        if (event.key === "Tab") {
          root.current?.querySelectorAll<HTMLButtonElement>(".lg-menu-item").forEach((row) => {
            row.tabIndex = -1;
          });
          trigger.focus({ preventScroll: true });
        }
      }}
    >
      <Menu {...props} className="aura-menu-engine" style={undefined} />
    </div>
  );
}

export const MaterialContextMenu = forwardRef<HTMLDivElement, ContextMenuProps>(
  function MaterialContextMenu(props, ref) {
    return <ContextMenu ref={ref} {...props} />;
  },
);

export const MaterialSwitch = forwardRef<HTMLButtonElement, SwitchProps>(
  function MaterialSwitch(props, ref) {
    return <Switch ref={ref} {...props} />;
  },
);

export const MaterialSegmentedControl = forwardRef<HTMLDivElement, SegmentedControlProps>(
  function MaterialSegmentedControl(props, ref) {
    return <SegmentedControl ref={ref} {...props} />;
  },
);

export const MaterialSearchField = forwardRef<HTMLInputElement, SearchFieldProps>(
  function MaterialSearchField(props, ref) {
    return <SearchField ref={ref} {...props} />;
  },
);

export const MaterialInput = forwardRef<HTMLInputElement, InputProps>(
  function MaterialInput(props, ref) {
    return <Input ref={ref} {...props} />;
  },
);

export const MaterialSelect = forwardRef<HTMLSelectElement, SelectProps>(
  function MaterialSelect(props, ref) {
    return <Select ref={ref} {...props} />;
  },
);

export const MaterialProgress = forwardRef<HTMLDivElement, ProgressProps>(
  function MaterialProgress(props, ref) {
    return <Progress ref={ref} {...props} />;
  },
);

export const MaterialSpinner = forwardRef<HTMLSpanElement, SpinnerProps>(
  function MaterialSpinner(props, ref) {
    return <Spinner ref={ref} {...props} />;
  },
);

function modalPartKind(node: ReactNode): string | null {
  if (!isValidElement(node)) return null;
  const kind = (node.type as unknown as Record<symbol, unknown> | null)?.[MODAL_PART_SYMBOL];
  return typeof kind === "string" ? kind : null;
}

function translateModalHeaderChildren(children: ReactNode): ReactNode {
  return Children.map(children, (child) => {
    if (!isValidElement(child)) return child;
    const kind = modalPartKind(child);
    const props = child.props as Record<string, unknown>;
    if (kind === "title") {
      return <Modal.Title key={child.key} {...(props as HTMLAttributes<HTMLHeadingElement>)} />;
    }
    if (kind === "action") {
      return <Modal.Action key={child.key} {...(props as HTMLAttributes<HTMLDivElement>)} />;
    }
    if (kind === "close") {
      return <Modal.Close key={child.key} {...(props as ButtonProps)} />;
    }
    return child;
  });
}

function translateModalChildren(children: ReactNode): ReactNode {
  return Children.map(children, (child) => {
    if (!isValidElement(child)) return child;
    const kind = modalPartKind(child);
    const props = child.props as Record<string, unknown>;
    if (kind === "header") {
      const { children: headerChildren, ...headerProps } = props as HTMLAttributes<HTMLDivElement>;
      return (
        <Modal.Header key={child.key} {...headerProps}>
          {translateModalHeaderChildren(headerChildren)}
        </Modal.Header>
      );
    }
    if (kind === "body") {
      return <Modal.Body key={child.key} {...(props as HTMLAttributes<HTMLDivElement>)} />;
    }
    if (kind === "footer") {
      return <Modal.Footer key={child.key} {...(props as HTMLAttributes<HTMLDivElement>)} />;
    }
    return child;
  });
}

export const MaterialModal = forwardRef<HTMLDialogElement, ModalProps>(function MaterialModal(
  { children, ...props },
  ref,
) {
  return (
    <Modal ref={ref} {...props}>
      {translateModalChildren(children)}
    </Modal>
  );
});

export const MaterialModalHeader = Modal.Header;
export const MaterialModalTitle = Modal.Title;
export const MaterialModalAction = Modal.Action;
export const MaterialModalClose = Modal.Close;
export const MaterialModalBody = Modal.Body;
export const MaterialModalFooter = Modal.Footer;

export const MaterialDialog = forwardRef<HTMLDialogElement, DialogProps>(
  function MaterialDialog(props, ref) {
    return <Dialog ref={ref} {...props} />;
  },
);

export const MaterialSheet = forwardRef<HTMLDialogElement, SheetProps>(
  function MaterialSheet(props, ref) {
    return <Sheet ref={ref} {...props} />;
  },
);

export const MaterialTabBar = forwardRef<HTMLDivElement, TabBarProps>(
  function MaterialTabBar(props, ref) {
    return <TabBar ref={ref} {...props} />;
  },
);

export const MaterialToolbar = forwardRef<HTMLDivElement, ToolbarProps>(
  function MaterialToolbar(props, ref) {
    return <Toolbar ref={ref} {...props} />;
  },
);

export const MaterialToolbarTitle = forwardRef<HTMLDivElement, ToolbarTitleProps>(
  function MaterialToolbarTitle(props, ref) {
    return <ToolbarTitle ref={ref} {...props} />;
  },
);

function SidebarContextBridge({
  bridgeContext,
  children,
}: {
  bridgeContext: Context<SidebarContextValue | null>;
  children?: ReactNode;
}) {
  const sidebar = useSidebar();
  return <bridgeContext.Provider value={sidebar}>{children}</bridgeContext.Provider>;
}

export const MaterialSidebarProvider = forwardRef<
  HTMLDivElement,
  SidebarProviderProps & { bridgeContext: Context<SidebarContextValue | null> }
>(function MaterialSidebarProvider({ bridgeContext, children, ...props }, ref) {
  return (
    <SidebarProvider ref={ref} {...props}>
      <SidebarContextBridge bridgeContext={bridgeContext}>{children}</SidebarContextBridge>
    </SidebarProvider>
  );
});

export const MaterialSidebar = forwardRef<HTMLElement, SidebarProps>(
  function MaterialSidebar(props, ref) {
    return <Sidebar ref={ref} {...props} />;
  },
);

export const MaterialSidebarTrigger = forwardRef<HTMLButtonElement, ButtonProps>(
  function MaterialSidebarTrigger(props, ref) {
    return <SidebarTrigger ref={ref} {...props} />;
  },
);

export const MaterialSidebarInset = forwardRef<HTMLElement, HTMLAttributes<HTMLElement>>(
  function MaterialSidebarInset(props, ref) {
    return <SidebarInset ref={ref} {...props} />;
  },
);

export const MaterialSidebarHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function MaterialSidebarHeader(props, ref) {
    return <SidebarHeader ref={ref} {...props} />;
  },
);

export const MaterialSidebarContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function MaterialSidebarContent(props, ref) {
    return <SidebarContent ref={ref} {...props} />;
  },
);

export const MaterialSidebarFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function MaterialSidebarFooter(props, ref) {
    return <SidebarFooter ref={ref} {...props} />;
  },
);

export const MaterialSidebarGroup = forwardRef<HTMLDivElement, SidebarGroupProps>(
  function MaterialSidebarGroup(props, ref) {
    return <SidebarGroup ref={ref} {...props} />;
  },
);

export const MaterialSidebarGroupLabel = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function MaterialSidebarGroupLabel(props, ref) {
    return <SidebarGroupLabel ref={ref} {...props} />;
  },
);

export const MaterialSidebarGroupContent = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement>
>(function MaterialSidebarGroupContent(props, ref) {
  return <SidebarGroupContent ref={ref} {...props} />;
});

export const MaterialSidebarMenu = forwardRef<HTMLUListElement, HTMLAttributes<HTMLUListElement>>(
  function MaterialSidebarMenu(props, ref) {
    return <SidebarMenu ref={ref} {...props} />;
  },
);

export const MaterialSidebarMenuItem = forwardRef<HTMLLIElement, SidebarMenuItemProps>(
  function MaterialSidebarMenuItem(props, ref) {
    return <SidebarMenuItem ref={ref} {...props} />;
  },
);

export const MaterialSidebarMenuButton = forwardRef<HTMLButtonElement, SidebarMenuButtonProps>(
  function MaterialSidebarMenuButton(props, ref) {
    return <SidebarMenuButton ref={ref} {...props} />;
  },
);

export const MaterialSidebarMenuBadge = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function MaterialSidebarMenuBadge(props, ref) {
    return <SidebarMenuBadge ref={ref} {...props} />;
  },
);

export const MaterialSidebarSeparator = forwardRef<HTMLHRElement, HTMLAttributes<HTMLHRElement>>(
  function MaterialSidebarSeparator(props, ref) {
    return <SidebarSeparator ref={ref} {...props} />;
  },
);
