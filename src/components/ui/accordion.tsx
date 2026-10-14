import * as React from "react";
import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

const Accordion = AccordionPrimitive.Root;

const AccordionItem = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Item>
>(({ className, ...props }, ref) => (
  <AccordionPrimitive.Item ref={ref} className={cn("border-b", className)} {...props} />
));
AccordionItem.displayName = "AccordionItem";

const AccordionTrigger = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Trigger>
>(({ className, children, ...props }, ref) => (
  <AccordionPrimitive.Header className="flex">
    <AccordionPrimitive.Trigger
      ref={ref}
      className={cn(
        "flex flex-1 items-center justify-between py-4 text-sm font-medium transition-colors hover:underline text-left [&[data-state=open]>svg]:rotate-180",
        className,
      )}
      {...props}
    >
      {children}
      <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none" />
    </AccordionPrimitive.Trigger>
  </AccordionPrimitive.Header>
));
AccordionTrigger.displayName = AccordionPrimitive.Trigger.displayName;

const AccordionContent = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Content>
>(({ className, children, ...props }, ref) => (
  <AccordionPrimitive.Content
    ref={ref}
    className="overflow-hidden text-sm data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down motion-reduce:animate-none"
    {...props}
  >
    <div className={cn("pb-4 pt-0", className)}>{children}</div>
  </AccordionPrimitive.Content>
));
AccordionContent.displayName = AccordionPrimitive.Content.displayName;

/** Controlled content stays mounted so reversal can start at its current height. */
function RetargetableAccordionContent({
  open,
  children,
  className,
}: {
  open: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const shell = React.useRef<HTMLDivElement>(null);
  const body = React.useRef<HTMLDivElement>(null);
  const animation = React.useRef<Animation | null>(null);
  const initialized = React.useRef(false);
  const targetHeight = React.useRef<number | null>(null);

  React.useLayoutEffect(() => {
    const element = shell.current;
    const content = body.current;
    if (!element || !content) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const resize = () => {
      const from = element.getBoundingClientRect().height;
      const to = open ? content.getBoundingClientRect().height : 0;
      if (initialized.current && targetHeight.current === to && !reduced.matches) return;
      targetHeight.current = to;
      animation.current?.cancel();
      animation.current = null;
      element.style.height = `${to}px`;
      if (initialized.current && !reduced.matches && Math.abs(from - to) >= 1) {
        const tween = element.animate([{ height: `${from}px` }, { height: `${to}px` }], {
          duration: 200,
          easing: getComputedStyle(element).getPropertyValue("--ease-out").trim(),
        });
        animation.current = tween;
        tween.onfinish = () => {
          if (animation.current === tween) animation.current = null;
        };
      }
      initialized.current = true;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(content);
    reduced.addEventListener("change", resize);
    return () => {
      observer.disconnect();
      reduced.removeEventListener("change", resize);
    };
  }, [open]);

  React.useLayoutEffect(() => () => animation.current?.cancel(), []);

  return (
    <AccordionPrimitive.Content
      ref={shell}
      forceMount
      aria-hidden={!open}
      inert={!open}
      className="overflow-hidden text-sm"
    >
      <div ref={body} className={cn("pb-4 pt-0", className)}>
        {children}
      </div>
    </AccordionPrimitive.Content>
  );
}

export {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
  RetargetableAccordionContent,
};
