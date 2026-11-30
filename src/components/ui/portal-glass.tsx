import {
  Children,
  cloneElement,
  createContext,
  forwardRef,
  isValidElement,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import type {
  ButtonProps,
  ContextMenuProps,
  DialogProps,
  GlassProps,
  InputProps,
  ModalProps,
  ProgressProps,
  SearchFieldProps,
  SegmentedControlProps,
  SheetProps,
  SidebarContextValue,
  SidebarGroupProps,
  SidebarMenuButtonProps,
  SidebarMenuItemProps,
  SidebarProps,
  SidebarProviderProps,
  SpinnerProps,
  SwitchProps,
  TabBarProps,
  ToolbarEntry,
  ToolbarItem,
  ToolbarProps,
  ToolbarTitleProps,
} from "glisse";
import { usePortalMaterialEnabled } from "@/hooks/use-portal-appearance";
import { Button } from "./button";
import { cn } from "@/lib/utils";
import "./portal-glass.css";

export { PortalActionMenu, type PortalActionMenuProps } from "./portal-action-menu";

const MODAL_PART_SYMBOL = Symbol.for("aura.glassModalPart");

let materialModulePromise: Promise<typeof import("./portal-glass-material")> | null = null;
function loadMaterial() {
  if (!materialModulePromise) {
    materialModulePromise = import("./portal-glass-material");
  }
  return materialModulePromise;
}

const MaterialButton = lazy(() => loadMaterial().then((m) => ({ default: m.MaterialButton })));
const MaterialSurface = lazy(() => loadMaterial().then((m) => ({ default: m.MaterialSurface })));
const MaterialContextMenu = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialContextMenu })),
);
const MaterialSwitch = lazy(() => loadMaterial().then((m) => ({ default: m.MaterialSwitch })));
const MaterialSegmentedControl = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialSegmentedControl })),
);
const MaterialSearchField = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialSearchField })),
);
const MaterialInput = lazy(() => loadMaterial().then((m) => ({ default: m.MaterialInput })));
const MaterialProgress = lazy(() => loadMaterial().then((m) => ({ default: m.MaterialProgress })));
const MaterialSpinner = lazy(() => loadMaterial().then((m) => ({ default: m.MaterialSpinner })));
const MaterialModal = lazy(() => loadMaterial().then((m) => ({ default: m.MaterialModal })));
const MaterialModalHeader = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialModalHeader })),
);
const MaterialModalTitle = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialModalTitle })),
);
const MaterialModalAction = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialModalAction })),
);
const MaterialModalClose = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialModalClose })),
);
const MaterialModalBody = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialModalBody })),
);
const MaterialModalFooter = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialModalFooter })),
);
const MaterialDialog = lazy(() => loadMaterial().then((m) => ({ default: m.MaterialDialog })));
const MaterialSheet = lazy(() => loadMaterial().then((m) => ({ default: m.MaterialSheet })));
const MaterialTabBar = lazy(() => loadMaterial().then((m) => ({ default: m.MaterialTabBar })));
const MaterialToolbar = lazy(() => loadMaterial().then((m) => ({ default: m.MaterialToolbar })));
const MaterialToolbarTitle = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialToolbarTitle })),
);
const MaterialSidebarProvider = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialSidebarProvider })),
);
const MaterialSidebar = lazy(() => loadMaterial().then((m) => ({ default: m.MaterialSidebar })));
const MaterialSidebarTrigger = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialSidebarTrigger })),
);
const MaterialSidebarInset = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialSidebarInset })),
);
const MaterialSidebarHeader = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialSidebarHeader })),
);
const MaterialSidebarContent = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialSidebarContent })),
);
const MaterialSidebarFooter = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialSidebarFooter })),
);
const MaterialSidebarGroup = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialSidebarGroup })),
);
const MaterialSidebarGroupLabel = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialSidebarGroupLabel })),
);
const MaterialSidebarGroupContent = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialSidebarGroupContent })),
);
const MaterialSidebarMenu = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialSidebarMenu })),
);
const MaterialSidebarMenuItem = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialSidebarMenuItem })),
);
const MaterialSidebarMenuButton = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialSidebarMenuButton })),
);
const MaterialSidebarMenuBadge = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialSidebarMenuBadge })),
);
const MaterialSidebarSeparator = lazy(() =>
  loadMaterial().then((m) => ({ default: m.MaterialSidebarSeparator })),
);

function markModalPart<T>(component: T, part: string): T {
  (component as unknown as Record<symbol, string>)[MODAL_PART_SYMBOL] = part;
  return component;
}

function getModalPart(node: ReactNode): string | null {
  if (!isValidElement(node)) return null;
  const part = (node.type as unknown as Record<symbol, unknown> | null)?.[MODAL_PART_SYMBOL];
  return typeof part === "string" ? part : null;
}

// Keep Glisse's material and press physics while classic views stay lean.
export const GlassButton = forwardRef<HTMLButtonElement, ButtonProps>(function GlassButton(
  { className, tint, variant, icon, destructive, loading, size, disabled, children, ...props },
  ref,
) {
  const materialEnabled = usePortalMaterialEnabled();
  const plainSize = size === "md" ? "default" : size;
  const plain = (
    <Button
      ref={ref}
      {...props}
      size={plainSize}
      disabled={disabled || loading}
      aria-busy={loading || props["aria-busy"]}
      variant={destructive ? "destructive" : variant === "filled" ? "default" : "outline"}
      className={cn("aura-plain-button", className)}
    >
      {icon}
      {children}
    </Button>
  );
  if (!materialEnabled) return plain;
  return (
    <Suspense fallback={plain}>
      <MaterialButton
        ref={ref}
        tint={tint}
        variant={variant}
        icon={icon}
        destructive={destructive}
        loading={loading}
        size={size}
        disabled={disabled}
        className={cn("aura-glass aura-glass-button", className)}
        {...props}
      >
        {children}
      </MaterialButton>
    </Suspense>
  );
});

export const GlassSurface = forwardRef<HTMLDivElement, GlassProps & { eager?: boolean }>(
  function GlassSurface({ className, variant, interactive, tint, eager, style, ...props }, ref) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = (
      <div ref={ref} style={style} className={cn("aura-plain-surface", className)} {...props} />
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSurface
          ref={ref}
          variant={variant}
          interactive={interactive}
          tint={tint}
          eager={eager}
          style={style}
          className={cn("aura-glass", className)}
          {...props}
        />
      </Suspense>
    );
  },
);

export const GlassContextMenu = forwardRef<HTMLDivElement, ContextMenuProps>(
  function GlassContextMenu(
    { items, "aria-label": ariaLabel, disabled, onOpenChange, className, children, ...props },
    ref,
  ) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = (
      <div ref={ref} className={className} {...props}>
        {children}
      </div>
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialContextMenu
          ref={ref}
          items={items}
          aria-label={ariaLabel}
          disabled={disabled}
          onOpenChange={onOpenChange}
          className={cn("aura-glass-context-menu", className)}
          {...props}
        >
          {children}
        </MaterialContextMenu>
      </Suspense>
    );
  },
);

export const GlassSwitch = forwardRef<HTMLButtonElement, SwitchProps>(function GlassSwitch(
  { checked: controlled, defaultChecked = false, onCheckedChange, className, onClick, ...props },
  ref,
) {
  const materialEnabled = usePortalMaterialEnabled();
  const [ownChecked, setOwnChecked] = useState(defaultChecked);
  const isChecked = controlled ?? ownChecked;
  const toggle = () => {
    const next = !isChecked;
    if (controlled === undefined) setOwnChecked(next);
    onCheckedChange?.(next);
  };
  const plain = (
    <button
      ref={ref}
      type="button"
      role="switch"
      aria-checked={isChecked}
      className={cn("aura-plain-switch", className)}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && !props.disabled) toggle();
      }}
      {...props}
    >
      <span aria-hidden="true" className="aura-plain-switch-thumb" />
    </button>
  );
  if (!materialEnabled) return plain;
  return (
    <Suspense fallback={plain}>
      <MaterialSwitch
        ref={ref}
        checked={controlled}
        defaultChecked={defaultChecked}
        onCheckedChange={onCheckedChange}
        className={cn("aura-glass", className)}
        onClick={onClick}
        {...props}
      />
    </Suspense>
  );
});

export const GlassSegmentedControl = forwardRef<HTMLDivElement, SegmentedControlProps>(
  function GlassSegmentedControl(
    { items, value: controlled, defaultValue = null, onValueChange, size, className, ...props },
    ref,
  ) {
    const materialEnabled = usePortalMaterialEnabled();
    const [ownValue, setOwnValue] = useState<string | null>(
      defaultValue ?? items[0]?.value ?? null,
    );
    const current = controlled !== undefined ? controlled : ownValue;
    const select = (next: string) => {
      if (controlled === undefined) setOwnValue(next);
      onValueChange?.(next);
    };
    const plain = (
      <div
        ref={ref}
        role="radiogroup"
        data-size={size}
        className={cn("aura-plain-segmented", className)}
        {...props}
      >
        {items.map((item) => (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={current === item.value}
            data-selected={current === item.value ? "" : undefined}
            onClick={() => select(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSegmentedControl
          ref={ref}
          items={items}
          value={controlled}
          defaultValue={defaultValue}
          onValueChange={onValueChange}
          size={size}
          className={cn("aura-glass", className)}
          {...props}
        />
      </Suspense>
    );
  },
);

export const GlassInput = forwardRef<HTMLInputElement, InputProps>(function GlassInput(
  {
    value,
    defaultValue,
    onValueChange,
    icon,
    trailing,
    clearable,
    size,
    className,
    style,
    ...props
  },
  ref,
) {
  const materialEnabled = usePortalMaterialEnabled();
  const plain = (
    <div className={cn("aura-plain-input", className)} style={style} data-size={size}>
      {icon && (
        <span className="aura-plain-input-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <input
        ref={ref}
        value={value}
        defaultValue={defaultValue}
        onChange={(event) => onValueChange?.(event.target.value)}
        {...props}
      />
      {trailing && <span className="aura-plain-input-trailing">{trailing}</span>}
    </div>
  );
  if (!materialEnabled) return plain;
  return (
    <Suspense fallback={plain}>
      <MaterialInput
        ref={ref}
        value={value}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        icon={icon}
        trailing={trailing}
        clearable={clearable}
        size={size}
        className={cn("aura-glass", className)}
        style={style}
        {...props}
      />
    </Suspense>
  );
});

export const GlassSearchField = forwardRef<HTMLInputElement, SearchFieldProps>(
  function GlassSearchField(
    {
      value,
      defaultValue,
      onValueChange,
      icon,
      trailing,
      clearable,
      size,
      placeholder = "Search",
      className,
      style,
      ...props
    },
    ref,
  ) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = (
      <div
        className={cn("aura-plain-input aura-plain-search", className)}
        style={style}
        data-size={size}
      >
        {icon && (
          <span className="aura-plain-input-icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <input
          ref={ref}
          type="search"
          placeholder={placeholder}
          value={value}
          defaultValue={defaultValue}
          onChange={(event) => onValueChange?.(event.target.value)}
          {...props}
        />
        {trailing && <span className="aura-plain-input-trailing">{trailing}</span>}
      </div>
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSearchField
          ref={ref}
          value={value}
          defaultValue={defaultValue}
          onValueChange={onValueChange}
          icon={icon}
          trailing={trailing}
          clearable={clearable}
          size={size}
          placeholder={placeholder}
          className={cn("aura-glass", className)}
          style={style}
          {...props}
        />
      </Suspense>
    );
  },
);

export const GlassProgress = forwardRef<HTMLDivElement, ProgressProps>(function GlassProgress(
  { value, max = 1, className, style, ...props },
  ref,
) {
  const materialEnabled = usePortalMaterialEnabled();
  const ratio =
    value === undefined ? undefined : Math.min(1, Math.max(0, max > 0 ? value / max : 0));
  const plain = (
    <div
      ref={ref}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      data-indeterminate={value === undefined ? "" : undefined}
      className={cn("aura-plain-progress", className)}
      style={style}
      {...props}
    >
      <span
        className="aura-plain-progress-fill"
        style={ratio === undefined ? undefined : { width: `${ratio * 100}%` }}
      />
    </div>
  );
  if (!materialEnabled) return plain;
  return (
    <Suspense fallback={plain}>
      <MaterialProgress
        ref={ref}
        value={value}
        max={max}
        className={className}
        style={style}
        {...props}
      />
    </Suspense>
  );
});

export const GlassSpinner = forwardRef<HTMLSpanElement, SpinnerProps>(function GlassSpinner(
  { size = "md", className, ...props },
  ref,
) {
  const materialEnabled = usePortalMaterialEnabled();
  const plain = (
    <span
      ref={ref}
      role="progressbar"
      aria-label={props["aria-label"] ?? "Loading"}
      data-size={size}
      className={cn("aura-plain-spinner", className)}
      {...props}
    />
  );
  if (!materialEnabled) return plain;
  return (
    <Suspense fallback={plain}>
      <MaterialSpinner ref={ref} size={size} className={className} {...props} />
    </Suspense>
  );
});

interface PlainModalContextValue {
  titleId: string;
  close: () => void;
}

const PlainModalContext = createContext<PlainModalContextValue | null>(null);

export const GlassModalHeader = markModalPart(
  forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function GlassModalHeader(
    { className, ...props },
    ref,
  ) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = <div ref={ref} className={cn("aura-plain-modal-header", className)} {...props} />;
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialModalHeader ref={ref} className={className} {...props} />
      </Suspense>
    );
  }),
  "header",
);

export const GlassModalTitle = markModalPart(
  forwardRef<HTMLHeadingElement, HTMLAttributes<HTMLHeadingElement>>(function GlassModalTitle(
    { className, ...props },
    ref,
  ) {
    const materialEnabled = usePortalMaterialEnabled();
    const plainModal = useContext(PlainModalContext);
    const plain = (
      <h2
        ref={ref}
        id={props.id ?? plainModal?.titleId}
        className={cn("aura-plain-modal-title", className)}
        {...props}
      />
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialModalTitle ref={ref} className={className} {...props} />
      </Suspense>
    );
  }),
  "title",
);

export const GlassModalAction = markModalPart(
  forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function GlassModalAction(
    { className, ...props },
    ref,
  ) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = <div ref={ref} className={cn("aura-plain-modal-action", className)} {...props} />;
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialModalAction ref={ref} className={className} {...props} />
      </Suspense>
    );
  }),
  "action",
);

export const GlassModalClose = markModalPart(
  forwardRef<HTMLButtonElement, ButtonProps>(function GlassModalClose(
    { className, children, icon, onClick, variant, destructive, tint, loading, size, ...props },
    ref,
  ) {
    const materialEnabled = usePortalMaterialEnabled();
    const plainModal = useContext(PlainModalContext);
    const isCross = children == null && icon == null;
    const plain = (
      <Button
        ref={ref}
        type="button"
        variant={destructive ? "destructive" : variant === "filled" ? "default" : "outline"}
        aria-label={isCross ? (props["aria-label"] ?? "Close") : props["aria-label"]}
        className={cn("aura-plain-modal-close", isCross && "aura-plain-modal-cross", className)}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) plainModal?.close();
        }}
        {...props}
      >
        {isCross ? (
          "×"
        ) : (
          <>
            {icon}
            {children}
          </>
        )}
      </Button>
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialModalClose
          ref={ref}
          variant={variant}
          destructive={destructive}
          tint={tint}
          loading={loading}
          size={size}
          icon={icon}
          className={className}
          onClick={onClick}
          {...props}
        >
          {children}
        </MaterialModalClose>
      </Suspense>
    );
  }),
  "close",
);

export const GlassModalBody = markModalPart(
  forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function GlassModalBody(
    { className, ...props },
    ref,
  ) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = <div ref={ref} className={cn("aura-plain-modal-body", className)} {...props} />;
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialModalBody ref={ref} className={className} {...props} />
      </Suspense>
    );
  }),
  "body",
);

export const GlassModalFooter = markModalPart(
  forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function GlassModalFooter(
    { className, ...props },
    ref,
  ) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = <div ref={ref} className={cn("aura-plain-modal-footer", className)} {...props} />;
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialModalFooter ref={ref} className={className} {...props} />
      </Suspense>
    );
  }),
  "footer",
);

const GlassModalRoot = forwardRef<HTMLDialogElement, ModalProps>(function GlassModal(
  {
    open: controlled,
    defaultOpen = false,
    onOpenChange,
    title,
    closeButton = true,
    action,
    footer,
    dismissible = true,
    size,
    className,
    children,
    ...props
  },
  ref,
) {
  const materialEnabled = usePortalMaterialEnabled();
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const open = controlled ?? ownOpen;
  const titleId = useId();
  const requestClose = useCallback(() => {
    if (controlled === undefined) setOwnOpen(false);
    onOpenChange?.(false);
  }, [controlled, onOpenChange]);

  useEffect(() => {
    if (materialEnabled || !open || !dismissible) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [materialEnabled, open, dismissible, requestClose]);

  if (materialEnabled) {
    return (
      <Suspense fallback={null}>
        <MaterialModal
          ref={ref}
          open={controlled}
          defaultOpen={defaultOpen}
          onOpenChange={onOpenChange}
          title={title}
          closeButton={closeButton}
          action={action}
          footer={footer}
          dismissible={dismissible}
          size={size}
          className={cn("aura-glass", className)}
          {...props}
        >
          {children}
        </MaterialModal>
      </Suspense>
    );
  }

  if (!open) return null;

  const held = Children.toArray(children);
  const headerPart = held.find((node) => getModalPart(node) === "header");
  const footerPart = held.find((node) => getModalPart(node) === "footer");
  const bodyPart = held.find((node) => getModalPart(node) === "body");
  const restBody = held.filter((node) => {
    const part = getModalPart(node);
    return part !== "header" && part !== "footer";
  });

  const resolvedHeader =
    headerPart ??
    (title != null || closeButton || action != null ? (
      <div className="aura-plain-modal-header">
        {title != null && (
          <h2 id={titleId} className="aura-plain-modal-title">
            {title}
          </h2>
        )}
        {action != null && <div className="aura-plain-modal-action">{action}</div>}
        {closeButton && (
          <Button
            type="button"
            variant="outline"
            aria-label="Close"
            className="aura-plain-modal-close aura-plain-modal-cross"
            onClick={requestClose}
          >
            ×
          </Button>
        )}
      </div>
    ) : null);

  const resolvedFooter =
    footerPart ?? (footer != null ? <div className="aura-plain-modal-footer">{footer}</div> : null);

  return (
    <dialog
      ref={ref}
      open
      aria-modal="true"
      aria-labelledby={props["aria-label"] ? undefined : titleId}
      className={cn("aura-plain-modal", className)}
      data-size={size}
      {...props}
    >
      <div
        className="aura-plain-overlay-scrim"
        aria-hidden="true"
        onClick={() => {
          if (dismissible) requestClose();
        }}
      />
      <div className="aura-plain-modal-card">
        <PlainModalContext.Provider value={{ titleId, close: requestClose }}>
          {resolvedHeader}
          {bodyPart ?? <div className="aura-plain-modal-body">{restBody}</div>}
          {resolvedFooter}
        </PlainModalContext.Provider>
      </div>
    </dialog>
  );
});

export const GlassModal = Object.assign(GlassModalRoot, {
  Header: GlassModalHeader,
  Title: GlassModalTitle,
  Action: GlassModalAction,
  Close: GlassModalClose,
  Body: GlassModalBody,
  Footer: GlassModalFooter,
});

export const GlassDialog = forwardRef<HTMLDialogElement, DialogProps>(function GlassDialog(
  {
    open: controlled,
    defaultOpen = false,
    onOpenChange,
    title,
    description,
    actions,
    dismissible = true,
    className,
    children,
    ...props
  },
  ref,
) {
  const materialEnabled = usePortalMaterialEnabled();
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const open = controlled ?? ownOpen;
  const titleId = useId();
  const requestClose = useCallback(() => {
    if (controlled === undefined) setOwnOpen(false);
    onOpenChange?.(false);
  }, [controlled, onOpenChange]);

  useEffect(() => {
    if (materialEnabled || !open || !dismissible) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [materialEnabled, open, dismissible, requestClose]);

  if (materialEnabled) {
    return (
      <Suspense fallback={null}>
        <MaterialDialog
          ref={ref}
          open={controlled}
          defaultOpen={defaultOpen}
          onOpenChange={onOpenChange}
          title={title}
          description={description}
          actions={actions}
          dismissible={dismissible}
          className={cn("aura-glass", className)}
          {...props}
        >
          {children}
        </MaterialDialog>
      </Suspense>
    );
  }

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      open
      role={dismissible ? undefined : "alertdialog"}
      aria-modal="true"
      aria-labelledby={title != null && !props["aria-label"] ? titleId : undefined}
      className={cn("aura-plain-dialog", className)}
      {...props}
    >
      <div
        className="aura-plain-overlay-scrim"
        aria-hidden="true"
        onClick={() => {
          if (dismissible) requestClose();
        }}
      />
      <div className="aura-plain-dialog-card">
        {title != null && (
          <h2 id={titleId} className="aura-plain-dialog-title">
            {title}
          </h2>
        )}
        {description != null && <p className="aura-plain-dialog-description">{description}</p>}
        {children}
        {actions != null && <div className="aura-plain-dialog-actions">{actions}</div>}
      </div>
    </dialog>
  );
});

export const GlassSheet = forwardRef<HTMLDialogElement, SheetProps>(function GlassSheet(
  {
    open: controlled,
    defaultOpen = false,
    onOpenChange,
    snapPoints,
    activeSnapPoint,
    setActiveSnapPoint,
    dismissible = true,
    fadeFromIndex,
    handle,
    title,
    closeButton = false,
    action,
    fullWidth,
    className,
    children,
    ...props
  },
  ref,
) {
  const materialEnabled = usePortalMaterialEnabled();
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const open = controlled ?? ownOpen;
  const titleId = useId();
  const requestClose = useCallback(() => {
    if (controlled === undefined) setOwnOpen(false);
    onOpenChange?.(false);
  }, [controlled, onOpenChange]);

  useEffect(() => {
    if (materialEnabled || !open || !dismissible) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [materialEnabled, open, dismissible, requestClose]);

  if (materialEnabled) {
    return (
      <Suspense fallback={null}>
        <MaterialSheet
          ref={ref}
          open={controlled}
          defaultOpen={defaultOpen}
          onOpenChange={onOpenChange}
          snapPoints={snapPoints}
          activeSnapPoint={activeSnapPoint}
          setActiveSnapPoint={setActiveSnapPoint}
          dismissible={dismissible}
          fadeFromIndex={fadeFromIndex}
          handle={handle}
          title={title}
          closeButton={closeButton}
          action={action}
          fullWidth={fullWidth}
          className={cn("aura-glass", className)}
          {...props}
        >
          {children}
        </MaterialSheet>
      </Suspense>
    );
  }

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      open
      aria-modal="true"
      aria-labelledby={title != null && !props["aria-label"] ? titleId : undefined}
      className={cn("aura-plain-sheet", className)}
      {...props}
    >
      <div
        className="aura-plain-overlay-scrim"
        aria-hidden="true"
        onClick={() => {
          if (dismissible) requestClose();
        }}
      />
      <div className="aura-plain-sheet-panel" data-full-width={fullWidth ? "" : undefined}>
        {(title != null || closeButton || action != null) && (
          <div className="aura-plain-sheet-bar">
            {title != null && (
              <h2 id={titleId} className="aura-plain-sheet-title">
                {title}
              </h2>
            )}
            {action != null && <div className="aura-plain-sheet-action">{action}</div>}
            {closeButton && (
              <Button
                type="button"
                variant="outline"
                aria-label="Close"
                className="aura-plain-modal-close aura-plain-modal-cross"
                onClick={requestClose}
              >
                ×
              </Button>
            )}
          </div>
        )}
        <div className="aura-plain-sheet-body">{children}</div>
      </div>
    </dialog>
  );
});

export const GlassTabBar = forwardRef<HTMLDivElement, TabBarProps>(function GlassTabBar(
  {
    items,
    value: controlled,
    defaultValue = null,
    onValueChange,
    link: LinkComp,
    className,
    ...props
  },
  ref,
) {
  const materialEnabled = usePortalMaterialEnabled();
  const [ownValue, setOwnValue] = useState<string | null>(defaultValue ?? items[0]?.value ?? null);
  const current = controlled !== undefined ? controlled : ownValue;
  const hasLinks = items.some((item) => item.href != null);
  const select = (next: string) => {
    if (controlled === undefined) setOwnValue(next);
    onValueChange?.(next);
  };
  const plain = (
    <div
      ref={ref}
      role={hasLinks ? "navigation" : "tablist"}
      className={cn("aura-plain-tab-bar", className)}
      {...props}
    >
      {items.map((item) => {
        const selected = current === item.value;
        const content = (
          <>
            {item.icon && (
              <span className="aura-plain-tab-icon" aria-hidden="true">
                {item.icon}
              </span>
            )}
            <span>{item.label}</span>
          </>
        );
        if (item.href != null) {
          const Anchor = LinkComp ?? "a";
          return (
            <Anchor
              key={item.value}
              href={item.href}
              aria-current={selected ? "page" : undefined}
              data-selected={selected ? "" : undefined}
              className="aura-plain-tab"
              onClick={() => select(item.value)}
            >
              {content}
            </Anchor>
          );
        }
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={selected}
            data-selected={selected ? "" : undefined}
            className="aura-plain-tab"
            onClick={() => select(item.value)}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
  if (!materialEnabled) return plain;
  return (
    <Suspense fallback={plain}>
      <MaterialTabBar
        ref={ref}
        items={items}
        value={controlled}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        link={LinkComp}
        className={cn("aura-glass", className)}
        {...props}
      />
    </Suspense>
  );
});

function isToolbarItemGroup(entry: ToolbarEntry): entry is ToolbarItem[] {
  return (
    Array.isArray(entry) &&
    entry.every(
      (item) =>
        item != null && typeof item === "object" && !isValidElement(item) && "label" in item,
    )
  );
}

export const GlassToolbar = forwardRef<HTMLDivElement, ToolbarProps>(function GlassToolbar(
  { items, className, ...props },
  ref,
) {
  const materialEnabled = usePortalMaterialEnabled();
  const plain = (
    <div ref={ref} role="toolbar" className={cn("aura-plain-toolbar", className)} {...props}>
      {items.map((entry, index) => {
        if (entry === "spacer") {
          return <span key={index} className="aura-plain-toolbar-spacer" />;
        }
        if (isToolbarItemGroup(entry)) {
          return (
            <div key={index} role="group" className="aura-plain-toolbar-group">
              {entry.map((item, itemIndex) =>
                item.href != null && !item.disabled ? (
                  <a
                    key={itemIndex}
                    href={item.href}
                    target={item.target}
                    rel={item.target === "_blank" ? "noopener" : undefined}
                    aria-label={item.icon != null ? item.label : undefined}
                    title={item.icon != null ? item.label : undefined}
                    className="aura-plain-toolbar-item"
                    onClick={item.onSelect}
                  >
                    {item.icon ?? item.label}
                  </a>
                ) : (
                  <button
                    key={itemIndex}
                    type="button"
                    aria-pressed={item.pressed}
                    aria-label={item.icon != null ? item.label : undefined}
                    title={item.icon != null ? item.label : undefined}
                    disabled={item.disabled}
                    className="aura-plain-toolbar-item"
                    onClick={item.onSelect}
                  >
                    {item.icon ?? item.label}
                  </button>
                ),
              )}
            </div>
          );
        }
        return (
          <div key={index} className="aura-plain-toolbar-slot">
            {entry}
          </div>
        );
      })}
    </div>
  );
  if (!materialEnabled) return plain;
  return (
    <Suspense fallback={plain}>
      <MaterialToolbar ref={ref} items={items} className={cn("aura-glass", className)} {...props} />
    </Suspense>
  );
});

export const GlassToolbarTitle = forwardRef<HTMLDivElement, ToolbarTitleProps>(
  function GlassToolbarTitle({ title, subtitle, className, ...props }, ref) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = (
      <div
        ref={ref}
        className={cn("lg-toolbar-title aura-plain-toolbar-title", className)}
        {...props}
      >
        <span className="lg-toolbar-title-text">{title}</span>
        {subtitle != null && subtitle !== false && (
          <span className="lg-toolbar-subtitle">{subtitle}</span>
        )}
      </div>
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialToolbarTitle
          ref={ref}
          title={title}
          subtitle={subtitle}
          className={className}
          {...props}
        />
      </Suspense>
    );
  },
);

const GlassSidebarContext = createContext<SidebarContextValue | null>(null);

interface PlainSidebarWithinValue {
  value: string | null;
  select: (next: string) => void;
}

const PlainSidebarWithinContext = createContext<PlainSidebarWithinValue>({
  value: null,
  select: () => {},
});

export function useGlassSidebar(): SidebarContextValue {
  const context = useContext(GlassSidebarContext);
  if (!context) {
    throw new Error("useGlassSidebar must be used within a GlassSidebarProvider.");
  }
  return context;
}

const PlainSidebarProvider = forwardRef<HTMLDivElement, SidebarProviderProps>(
  function PlainSidebarProvider(
    {
      defaultOpen = true,
      open: controlled,
      onOpenChange,
      shortcut = "b",
      breakpoint = 768,
      className,
      children,
      ...props
    },
    forwardedRef,
  ) {
    const rootRef = useRef<HTMLDivElement>(null);
    useImperativeHandle(forwardedRef, () => rootRef.current!);
    const [ownOpen, setOwnOpen] = useState(defaultOpen);
    const open = controlled ?? ownOpen;
    const setOpen = useCallback(
      (next: boolean) => {
        if (controlled === undefined) setOwnOpen(next);
        onOpenChange?.(next);
      },
      [controlled, onOpenChange],
    );
    const [openMobile, setOpenMobile] = useState(false);
    const [isMobile, setIsMobile] = useState(false);

    useEffect(() => {
      const node = rootRef.current;
      if (!node || typeof ResizeObserver === "undefined") return;
      const update = () => {
        const narrow = node.offsetWidth > 0 && node.offsetWidth < breakpoint;
        setIsMobile(narrow);
      };
      update();
      const observer = new ResizeObserver(update);
      observer.observe(node);
      return () => observer.disconnect();
    }, [breakpoint]);

    const toggleSidebar = useCallback(() => {
      if (isMobile) setOpenMobile((now) => !now);
      else setOpen(!open);
    }, [isMobile, open, setOpen]);

    useEffect(() => {
      if (!shortcut) return;
      const onKeyDown = (event: KeyboardEvent) => {
        if (
          event.key.toLowerCase() !== shortcut.toLowerCase() ||
          !(event.metaKey || event.ctrlKey) ||
          event.altKey ||
          event.shiftKey
        ) {
          return;
        }
        event.preventDefault();
        toggleSidebar();
      };
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }, [shortcut, toggleSidebar]);

    const state: "expanded" | "collapsed" = open ? "expanded" : "collapsed";
    const value = useMemo<SidebarContextValue>(
      () => ({
        state,
        open,
        setOpen,
        openMobile,
        setOpenMobile,
        isMobile,
        toggleSidebar,
      }),
      [state, open, setOpen, openMobile, isMobile, toggleSidebar],
    );

    return (
      <GlassSidebarContext.Provider value={value}>
        <div
          ref={rootRef}
          className={cn("aura-plain-sidebar-wrapper", className)}
          data-state={state}
          {...props}
        >
          {children}
        </div>
      </GlassSidebarContext.Provider>
    );
  },
);

export const GlassSidebarProvider = forwardRef<HTMLDivElement, SidebarProviderProps>(
  function GlassSidebarProvider({ className, children, ...props }, ref) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = (
      <PlainSidebarProvider ref={ref} className={className} {...props}>
        {children}
      </PlainSidebarProvider>
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSidebarProvider
          ref={ref}
          bridgeContext={GlassSidebarContext}
          className={cn("aura-glass-sidebar-wrapper", className)}
          {...props}
        >
          {children}
        </MaterialSidebarProvider>
      </Suspense>
    );
  },
);

export const GlassSidebar = forwardRef<HTMLElement, SidebarProps>(function GlassSidebar(
  {
    side = "start",
    collapsible = "offcanvas",
    value: controlled,
    defaultValue = null,
    onValueChange,
    className,
    children,
    ...props
  },
  ref,
) {
  const materialEnabled = usePortalMaterialEnabled();
  const sidebar = useContext(GlassSidebarContext);
  const [ownValue, setOwnValue] = useState<string | null>(defaultValue);
  const currentValue = controlled !== undefined ? controlled : ownValue;
  const select = useCallback(
    (next: string) => {
      if (controlled === undefined) setOwnValue(next);
      if (next !== currentValue) onValueChange?.(next);
      if (sidebar?.isMobile) sidebar.setOpenMobile(false);
    },
    [controlled, currentValue, onValueChange, sidebar],
  );
  const isMobile = Boolean(sidebar?.isMobile && collapsible !== "none");
  const open = sidebar
    ? isMobile
      ? sidebar.openMobile
      : collapsible === "none" || sidebar.open
    : true;
  const plain = (
    <PlainSidebarWithinContext.Provider value={{ value: currentValue, select }}>
      <div
        className="aura-plain-sidebar"
        data-state={open ? "expanded" : "collapsed"}
        data-collapsible={collapsible}
        data-side={side}
        data-mobile={isMobile ? "" : undefined}
      >
        <nav ref={ref} className={cn("aura-plain-sidebar-panel", className)} {...props}>
          {children}
        </nav>
      </div>
    </PlainSidebarWithinContext.Provider>
  );
  if (!materialEnabled) return plain;
  return (
    <Suspense fallback={plain}>
      <MaterialSidebar
        ref={ref}
        side={side}
        collapsible={collapsible}
        value={controlled}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        className={cn("aura-glass", className)}
        {...props}
      >
        {children}
      </MaterialSidebar>
    </Suspense>
  );
});

export const GlassSidebarTrigger = forwardRef<HTMLButtonElement, ButtonProps>(
  function GlassSidebarTrigger(
    { icon, onClick, className, variant, destructive, tint, loading, size, ...props },
    ref,
  ) {
    const materialEnabled = usePortalMaterialEnabled();
    const sidebar = useContext(GlassSidebarContext);
    const plain = (
      <Button
        ref={ref}
        type="button"
        variant="outline"
        aria-label={props["aria-label"] ?? "Toggle Sidebar"}
        aria-expanded={sidebar ? (sidebar.isMobile ? sidebar.openMobile : sidebar.open) : undefined}
        className={cn("aura-plain-sidebar-trigger", className)}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) sidebar?.toggleSidebar();
        }}
        {...props}
      >
        {icon ?? "☰"}
      </Button>
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSidebarTrigger
          ref={ref}
          icon={icon}
          variant={variant}
          destructive={destructive}
          tint={tint}
          loading={loading}
          size={size}
          className={cn("aura-glass", className)}
          onClick={onClick}
          {...props}
        />
      </Suspense>
    );
  },
);

export const GlassSidebarInset = forwardRef<HTMLElement, HTMLAttributes<HTMLElement>>(
  function GlassSidebarInset({ className, ...props }, ref) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = (
      <main ref={ref} className={cn("aura-plain-sidebar-inset", className)} {...props} />
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSidebarInset ref={ref} className={className} {...props} />
      </Suspense>
    );
  },
);

export const GlassSidebarHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function GlassSidebarHeader({ className, ...props }, ref) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = (
      <div ref={ref} className={cn("aura-plain-sidebar-header", className)} {...props} />
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSidebarHeader ref={ref} className={className} {...props} />
      </Suspense>
    );
  },
);

export const GlassSidebarContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function GlassSidebarContent({ className, ...props }, ref) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = (
      <div ref={ref} className={cn("aura-plain-sidebar-content", className)} {...props} />
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSidebarContent ref={ref} className={className} {...props} />
      </Suspense>
    );
  },
);

export const GlassSidebarFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function GlassSidebarFooter({ className, ...props }, ref) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = (
      <div ref={ref} className={cn("aura-plain-sidebar-footer", className)} {...props} />
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSidebarFooter ref={ref} className={className} {...props} />
      </Suspense>
    );
  },
);

export const GlassSidebarGroup = forwardRef<HTMLDivElement, SidebarGroupProps>(
  function GlassSidebarGroup(
    { collapsible, defaultOpen, open, onOpenChange, className, ...props },
    ref,
  ) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = (
      <div ref={ref} className={cn("aura-plain-sidebar-group", className)} {...props} />
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSidebarGroup
          ref={ref}
          collapsible={collapsible}
          defaultOpen={defaultOpen}
          open={open}
          onOpenChange={onOpenChange}
          className={className}
          {...props}
        />
      </Suspense>
    );
  },
);

export const GlassSidebarGroupLabel = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function GlassSidebarGroupLabel({ className, ...props }, ref) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = (
      <div ref={ref} className={cn("aura-plain-sidebar-group-label", className)} {...props} />
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSidebarGroupLabel ref={ref} className={className} {...props} />
      </Suspense>
    );
  },
);

export const GlassSidebarGroupContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function GlassSidebarGroupContent({ className, ...props }, ref) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = (
      <div ref={ref} className={cn("aura-plain-sidebar-group-content", className)} {...props} />
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSidebarGroupContent ref={ref} className={className} {...props} />
      </Suspense>
    );
  },
);

export const GlassSidebarMenu = forwardRef<HTMLUListElement, HTMLAttributes<HTMLUListElement>>(
  function GlassSidebarMenu({ className, ...props }, ref) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = <ul ref={ref} className={cn("aura-plain-sidebar-menu", className)} {...props} />;
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSidebarMenu ref={ref} className={className} {...props} />
      </Suspense>
    );
  },
);

export const GlassSidebarMenuItem = forwardRef<HTMLLIElement, SidebarMenuItemProps>(
  function GlassSidebarMenuItem(
    { collapsible, defaultOpen, open, onOpenChange, className, ...props },
    ref,
  ) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = (
      <li ref={ref} className={cn("aura-plain-sidebar-menu-item", className)} {...props} />
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSidebarMenuItem
          ref={ref}
          collapsible={collapsible}
          defaultOpen={defaultOpen}
          open={open}
          onOpenChange={onOpenChange}
          className={className}
          {...props}
        />
      </Suspense>
    );
  },
);

function renderSidebarSlot(
  render: ReactElement | undefined,
  mergedProps: Record<string, unknown>,
  children: ReactNode,
) {
  if (!render) {
    return (
      <button type="button" {...mergedProps}>
        {children}
      </button>
    );
  }
  const existing = (render.props ?? {}) as Record<string, unknown>;
  const nextProps: Record<string, unknown> = { ...mergedProps };
  for (const [key, val] of Object.entries(existing)) {
    const ours = mergedProps[key];
    if (key === "className") {
      nextProps[key] = cn(ours as string | undefined, val as string | undefined);
    } else if (key === "style") {
      nextProps[key] = {
        ...(ours as CSSProperties | undefined),
        ...(val as CSSProperties | undefined),
      };
    } else if (/^on[A-Z]/.test(key) && typeof ours === "function" && typeof val === "function") {
      nextProps[key] = (...args: unknown[]) => {
        (val as (...a: unknown[]) => void)(...args);
        (ours as (...a: unknown[]) => void)(...args);
      };
    } else if (val !== undefined) {
      nextProps[key] = val;
    }
  }
  return cloneElement(render, nextProps, children ?? (existing.children as ReactNode));
}

export const GlassSidebarMenuButton = forwardRef<HTMLButtonElement, SidebarMenuButtonProps>(
  function GlassSidebarMenuButton(
    { isActive, value, render, size = "default", tooltip, className, children, onClick, ...props },
    ref,
  ) {
    const materialEnabled = usePortalMaterialEnabled();
    const within = useContext(PlainSidebarWithinContext);
    const active = isActive ?? (value !== undefined && value === within.value);
    const plain = renderSidebarSlot(
      render,
      {
        ref,
        className: cn("aura-plain-sidebar-menu-button", className),
        "data-size": size === "default" ? undefined : size,
        "data-active": active ? "" : undefined,
        "aria-current": active ? "page" : undefined,
        onClick: (event: React.MouseEvent<HTMLButtonElement>) => {
          onClick?.(event);
          if (value !== undefined && !event.defaultPrevented) within.select(value);
        },
        ...props,
      },
      children,
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSidebarMenuButton
          ref={ref}
          isActive={isActive}
          value={value}
          render={render}
          size={size}
          tooltip={tooltip}
          className={className}
          onClick={onClick}
          {...props}
        >
          {children}
        </MaterialSidebarMenuButton>
      </Suspense>
    );
  },
);

export const GlassSidebarMenuBadge = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function GlassSidebarMenuBadge({ className, ...props }, ref) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = (
      <div ref={ref} className={cn("aura-plain-sidebar-menu-badge", className)} {...props} />
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSidebarMenuBadge ref={ref} className={className} {...props} />
      </Suspense>
    );
  },
);

export const GlassSidebarSeparator = forwardRef<HTMLHRElement, HTMLAttributes<HTMLHRElement>>(
  function GlassSidebarSeparator({ className, ...props }, ref) {
    const materialEnabled = usePortalMaterialEnabled();
    const plain = (
      <hr ref={ref} className={cn("aura-plain-sidebar-separator", className)} {...props} />
    );
    if (!materialEnabled) return plain;
    return (
      <Suspense fallback={plain}>
        <MaterialSidebarSeparator ref={ref} className={className} {...props} />
      </Suspense>
    );
  },
);
