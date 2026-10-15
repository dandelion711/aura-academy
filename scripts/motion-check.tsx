/* eslint-disable react-refresh/only-export-components -- Standalone development harness entry. */
// Development-only regression harness. See docs/portal-design-motion.md for setup.
// Simulates live media-query changes without changing the user's OS preference.
import React, { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { usePageEntrance, type PageEntranceMode } from "../src/hooks/use-page-entrance";
import { useNavigationIndicator } from "../src/hooks/use-navigation-indicator";
import { I18nProvider } from "../src/i18n/I18nProvider";
import {
  ExpandableDataSection,
  PaginatedDataSection,
} from "../src/components/portal/ExpandableDataSection";
import { StatusMixChart } from "../src/components/portal/StatusMixChart";
import { NotificationInvitation } from "../src/components/pwa/NotificationInvitation";
import { WidgetBoundary } from "../src/components/portal/WidgetBoundary";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  RetargetableAccordionContent,
} from "../src/components/ui/accordion";
import "../src/styles.css";

const nativeMatchMedia = window.matchMedia.bind(window);
let reduced = false;
const queries = new Set<MediaQueryList>();
window.matchMedia = (query: string) => {
  if (!query.includes("prefers-reduced-motion")) return nativeMatchMedia(query);
  const events = new EventTarget();
  const media = {
    media: query,
    get matches() {
      return query.includes("no-preference") ? !reduced : reduced;
    },
    onchange: null,
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    dispatchEvent: events.dispatchEvent.bind(events),
    addListener: (listener: EventListener) => events.addEventListener("change", listener),
    removeListener: (listener: EventListener) => events.removeEventListener("change", listener),
  } as MediaQueryList;
  queries.add(media);
  return media;
};
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const setReduced = async (value: boolean) => {
  reduced = value;
  queries.forEach((query) => query.dispatchEvent(new Event("change")));
  await wait(40);
};

function Surface({ view }: { view: number }) {
  const content = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  usePageEntrance(content, String(view));
  useNavigationIndicator(nav);
  return (
    <div className="learning-workspace p-6">
      <nav ref={nav} className="portal-navigation relative w-52">
        <span data-nav-indicator className="portal-nav-indicator" />
        {[0, 1].map((i) => (
          <button
            key={i}
            className="portal-nav-item relative block h-12 w-full text-left"
            aria-current={view % 2 === i ? "page" : undefined}
          >
            View {i + 1}
          </button>
        ))}
      </nav>
      <div ref={content} className="mt-6">
        <div data-motion-enter className="portal-card portal-card-hover p-6">
          Readable records — view {view}
          <div className="mt-4 h-2 bg-slate-100">
            <div data-motion-progress className="h-full bg-emerald-500" style={{ width: "75%" }} />
          </div>
        </div>
      </div>
    </div>
  );
}

function DeferredEntranceSurface({
  ready,
  view,
  mode,
}: {
  ready: boolean;
  view: number;
  mode: PageEntranceMode;
}) {
  const scope = useRef<HTMLDivElement>(null);
  usePageEntrance(scope, String(view), true, mode);
  return (
    <div ref={scope} data-deferred-scope>
      <WidgetBoundary ready={ready} label="Overview" className="portal-card p-6">
        <div style={{ height: 96 }}>Workflow data {view}</div>
      </WidgetBoundary>
    </div>
  );
}

function DeferredEntranceFixture() {
  const [mode, setMode] = useState<PageEntranceMode>("normal");
  const [midpoint, setMidpoint] = useState(false);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState(0);
  const [moving, setMoving] = useState(false);
  const [mounted, setMounted] = useState(true);
  return (
    <div data-deferred-fixture>
      <button
        data-deferred-start
        onClick={() => {
          setReady(false);
          setMoving(false);
          setMode("normal");
          setView((value) => value + 1);
        }}
      >
        Switch workflow
      </button>
      <button
        data-deferred-window
        onClick={() => {
          setReady(false);
          setMoving(true);
          setMidpoint(false);
          setMode("widget");
          setView((value) => value + 1);
        }}
      >
        Switch with window transition
      </button>
      <button data-deferred-ready onClick={() => setReady(true)}>
        Complete loading
      </button>
      <button data-deferred-midpoint onClick={() => setMidpoint(true)}>
        Reach zoom midpoint
      </button>
      <button data-deferred-finish onClick={() => setMoving(false)}>
        Finish window transition
      </button>
      <button data-deferred-unmount onClick={() => setMounted(false)}>
        Unmount workflow
      </button>
      <div
        className="portal-app-frame"
        data-widget-transition={moving ? "open" : undefined}
        data-widget-entrance={moving ? (midpoint ? "ready" : "waiting") : undefined}
      >
        {mounted && <DeferredEntranceSurface ready={ready} view={view} mode={mode} />}
      </div>
    </div>
  );
}

function InteractionFixtures() {
  const [attention, setAttention] = useState("");
  const [count, setCount] = useState(1);
  const [filtered, setFiltered] = useState(false);
  const [invitation, setInvitation] = useState(false);
  const [widgetsReady, setWidgetsReady] = useState(false);
  const [widgetsError, setWidgetsError] = useState(false);
  const [widgetExtra, setWidgetExtra] = useState(false);
  const rows = (visible: number) => (
    <div>
      {Array.from({ length: visible }, (_, i) => (
        <div key={i} data-record-reveal className="py-2">
          Record {i + 1}
        </div>
      ))}
    </div>
  );
  return (
    <I18nProvider>
      <div className="learning-workspace space-y-4 p-6" data-interaction-fixtures>
        <div data-widget-fixtures>
          <button
            data-widget-toggle
            onClick={() => {
              setWidgetsReady((value) => !value);
              setWidgetExtra(false);
            }}
          >
            Toggle widget data
          </button>
          <button data-widget-error onClick={() => setWidgetsError((value) => !value)}>
            Toggle widget error
          </button>
          <button data-widget-extra onClick={() => setWidgetExtra(true)}>
            Add late records
          </button>
          {[96, 360].map((height) => (
            <div key={height} data-widget-height={height}>
              <WidgetBoundary
                ready={widgetsReady}
                error={widgetsError ? "Could not load this section. Try again." : undefined}
                onRetry={() => setWidgetsError(false)}
                label={height === 96 ? "Attendance" : "Your performance"}
                className="portal-card p-6"
              >
                <button style={{ height }} className="w-full text-left">
                  <span className="block">Loaded widget</span>
                  <span className="block">Course records</span>
                  <span className="block">Ready to view</span>
                </button>
                {height === 360 && widgetExtra && (
                  <div style={{ height: 140 }}>More loaded records</div>
                )}
              </WidgetBoundary>
            </div>
          ))}
          <div data-widget-cached>
            <WidgetBoundary ready label="Overview">
              Cached widget
            </WidgetBoundary>
          </div>
          <div className="grid grid-cols-2 gap-4" data-widget-grid>
            {[96, 160].map((height) => (
              <WidgetBoundary
                key={height}
                ready={widgetsReady}
                label={height === 96 ? "Attendance" : "Your performance"}
                className="portal-card p-6"
              >
                <div style={{ height }}>Grid widget</div>
              </WidgetBoundary>
            ))}
          </div>
          <style>{`[data-widget-span-grid] > :first-child { grid-row: span 2; }`}</style>
          <div
            data-widget-span-grid
            style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 12 }}
          >
            {[300, 196, 96, 84].map((height, index) => (
              <WidgetBoundary
                key={height}
                ready={widgetsReady}
                label="Overview"
                className={`portal-card p-6 ${index === 0 ? "portal-next-lesson" : ""}`}
              >
                <button className="block h-full w-full text-left">
                  <span className="block" style={{ minHeight: height }}>
                    Spanning grid record
                  </span>
                </button>
              </WidgetBoundary>
            ))}
          </div>
        </div>
        <div data-expandable>
          <ExpandableDataSection
            title="Expandable fixture"
            total={5}
            initialCount={2}
            renderContent={rows}
          />
        </div>
        <div data-pagination>
          <button data-filter onClick={() => setFiltered((value) => !value)}>
            Filter fixture
          </button>
          <PaginatedDataSection
            title="Pagination fixture"
            total={filtered ? 2 : 5}
            initialCount={2}
            pageSize={1}
            renderContent={rows}
          />
        </div>
        <div data-chart>
          <button data-chart-update onClick={() => setCount((value) => value + 1)}>
            Update chart
          </button>
          <StatusMixChart
            items={[{ status: "complete", label: "Complete", color: "#173c5a", count }]}
            totalLabel="Records"
            ariaLabel="Fixture chart"
          />
        </div>
        <Accordion type="single" collapsible value={attention} onValueChange={setAttention}>
          <AccordionItem value="fixture">
            <AccordionTrigger data-attention-trigger>Attention fixture</AccordionTrigger>
            <RetargetableAccordionContent open={attention === "fixture"}>
              <div className="p-8">
                <button data-attention-row>Retained row</button>
              </div>
            </RetargetableAccordionContent>
          </AccordionItem>
        </Accordion>
        <button data-show-invitation onClick={() => setInvitation(true)}>
          Show invitation fixture
        </button>
        {invitation && (
          <NotificationInvitation
            userId="motion-fixture"
            busy={false}
            error=""
            onAccept={async () => false}
          />
        )}
        <DeferredEntranceFixture />
      </div>
    </I18nProvider>
  );
}

function App() {
  const [view, setView] = useState(0);
  const [mounted, setMounted] = useState(true);
  const [results, setResults] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [fixtureVersion, setFixtureVersion] = useState(0);
  const run = async () => {
    flushSync(() => setFixtureVersion((value) => value + 1));
    setRunning(true);
    setResults([]);
    const checks: string[] = [];
    const check = (condition: boolean, message: string) => {
      checks.push(`${condition ? "PASS" : "FAIL"} ${message}`);
      setResults([...checks]);
    };
    const card = () => document.querySelector<HTMLElement>("[data-motion-enter]")!;
    const go = (value: number) => {
      // Entrance motion deliberately skips offscreen records, including in short viewports.
      card().scrollIntoView({ block: "center", behavior: "instant" });
      flushSync(() => setView(value));
    };
    try {
      await setReduced(false);
      go(2);
      await wait(40);
      check(getComputedStyle(card()).transform !== "none", "Default mode animates the entrance");
      check(
        Math.abs(
          new DOMMatrix(getComputedStyle(card()).transform).m42 -
            new DOMMatrix(card().style.transform).m42,
        ) < 0.1,
        "Clickable tile follows GSAP directly without a competing CSS transition",
      );
      await setReduced(true);
      check(
        getComputedStyle(card()).transform === "none",
        "Switching during an entrance removes its spatial transform",
      );
      go(3);
      await wait(30);
      check(getComputedStyle(card()).transform === "none", "Reduced entrance has no translation");
      check(
        Number(getComputedStyle(card()).opacity) < 1,
        "Reduced entrance preserves a brief fade",
      );
      const progress = document.querySelector<HTMLElement>("[data-motion-progress]")!;
      check(
        getComputedStyle(progress).transform === "none",
        "Reduced progress shows its true value immediately",
      );
      await wait(350);
      check(
        card().style.transform === "" && card().style.opacity === "",
        "Entrance releases inline styles",
      );
      const nav = document.querySelector<HTMLElement>(".portal-navigation")!;
      const selected = nav.querySelector<HTMLElement>("[aria-current]")!;
      const indicator = nav.querySelector<HTMLElement>("[data-nav-indicator]")!;
      check(
        Math.abs(indicator.getBoundingClientRect().top - selected.getBoundingClientRect().top) < 1,
        "Reduced navigation remains aligned with the selection",
      );
      await setReduced(false);
      go(4);
      await wait(450);
      check(
        card().style.transform === "" && card().style.opacity === "",
        "Restoring default motion leaves no stale styles",
      );
      check(
        Math.abs(
          indicator.getBoundingClientRect().top -
            nav.querySelector<HTMLElement>("[aria-current]")!.getBoundingClientRect().top,
        ) < 1,
        "Default navigation remains aligned after preference changes",
      );
      await setReduced(true);
      go(5);
      await wait(20);
      flushSync(() => setMounted(false));
      check(
        !nav.hasAttribute("data-motion-ready") && indicator.style.transform === "",
        "Unmount during animation cleans up the indicator and observers",
      );
      flushSync(() => setMounted(true));
      await wait(200);
      check(
        getComputedStyle(card()).opacity === "1",
        "Remount under reduced motion remains visible",
      );
      await setReduced(false);
      const fixture = document.querySelector<HTMLElement>("[data-interaction-fixtures]")!;
      const click = (element: Element) =>
        flushSync(() =>
          element.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })),
        );
      const widgets = fixture.querySelector<HTMLElement>("[data-widget-fixtures]")!;
      const small = widgets.querySelector<HTMLElement>('[data-widget-height="96"] > div')!;
      const large = widgets.querySelector<HTMLElement>('[data-widget-height="360"] > div')!;
      const toggle = widgets.querySelector("[data-widget-toggle]")!;
      const loadingHeight = small.getBoundingClientRect().height;
      const spanningGrid = widgets.querySelector<HTMLElement>("[data-widget-span-grid]")!;
      const spanningCards = [...spanningGrid.children] as HTMLElement[];
      const gridSnapshot = () => {
        const top = spanningGrid.getBoundingClientRect().top;
        return spanningCards.map((card) => {
          const bounds = card.getBoundingClientRect();
          return {
            height: bounds.height,
            top: bounds.top - top,
            active: card.hasAttribute("data-resizing"),
          };
        });
      };
      const spanningFrames = [gridSnapshot()];
      const loadingContent = small.querySelector<HTMLElement>(".widget-content")!;
      check(
        loadingContent.hidden && loadingContent.childElementCount === 0,
        "Loading keeps an empty hidden content frame without mounting incomplete data",
      );
      const preview = small.querySelector<HTMLElement>(".widget-preview")!;
      check(
        preview.inert &&
          preview.getAttribute("aria-hidden") === "true" &&
          getComputedStyle(preview).filter === "blur(16px)" &&
          preview.textContent!.includes("English B2"),
        "Blurred previews contain portal demo data and remain inert and decorative",
      );
      check(
        Boolean(small.querySelector(".widget-loading-ring")) &&
          !small.querySelector(".widget-lock-badge, .widget-lock-shackle"),
        "The loading circle remains without a lock sprite",
      );
      click(widgets.querySelector("[data-widget-error]")!);
      check(
        !small.querySelector(".widget-preview") &&
          Boolean(small.querySelector('[role="alert"]')) &&
          !small.querySelector(".widget-loading-ring"),
        "Failed loads show a readable retry state without a spinner or preview",
      );
      click(small.querySelector("button")!);
      await wait(40);
      check(Boolean(small.querySelector(".widget-preview")), "Retry restores the loading preview");
      small.scrollIntoView({ block: "center", behavior: "instant" });
      click(toggle);
      const captureGrid = () => {
        const frame = gridSnapshot();
        spanningFrames.push(frame);
        if (frame.some((card) => card.active)) requestAnimationFrame(captureGrid);
      };
      captureGrid();
      const content = small.querySelector<HTMLElement>(".widget-content")!;
      check(
        content === loadingContent && !content.hidden,
        "The content frame remains mounted underneath the fading cover",
      );
      const coverExit = small.querySelector<HTMLElement>(".widget-cover")!.getAnimations()[0];
      check(
        (coverExit.effect as KeyframeEffect)
          .getKeyframes()
          .every((frame) => !("transform" in frame)),
        "The loading cover fades without stretching or scaling the widget",
      );
      const pieces = [...content.querySelectorAll<HTMLElement>("button > span")];
      const fog = pieces.map((piece) => piece.getAnimations()[0]);
      const sharpen = fog[0];
      check(
        Boolean(sharpen) &&
          (sharpen.effect as KeyframeEffect).getKeyframes()[0].filter === "blur(6px)",
        "Successful loading reveals real content from a soft fog",
      );
      check(
        fog.length === 3 &&
          fog.every((animation, index) => animation?.effect?.getTiming().delay === index * 30),
        "Content groups assemble independently with a short stagger",
      );
      sharpen.pause();
      sharpen.currentTime = 0;
      const initialBlur = parseFloat(getComputedStyle(pieces[0]).filter.replace("blur(", ""));
      sharpen.currentTime = 140;
      const middleBlur = parseFloat(getComputedStyle(pieces[0]).filter.replace("blur(", ""));
      check(
        initialBlur === 6 && middleBlur > 0 && middleBlur < 6,
        "Content visibly unblurs through intermediate frames",
      );
      fog.forEach((animation) => animation.finish());
      const resizing = (element: HTMLElement) => element.hasAttribute("data-resizing");
      check(
        resizing(small) && resizing(large) && Boolean(small.style.height && large.style.height),
        "React Spring starts measured height changes for shrinking and growing widgets",
      );
      const landingHeights: number[] = [];
      const captureLanding = () => {
        landingHeights.push(large.getBoundingClientRect().height);
        if (resizing(large)) requestAnimationFrame(captureLanding);
      };
      captureLanding();
      await wait(80);
      check(
        small.getBoundingClientRect().height < loadingHeight - 1 &&
          large.getBoundingClientRect().height > loadingHeight + 1,
        "Resize includes intermediate sizes in both directions",
      );
      check(
        small.getAttribute("aria-busy") === "false" &&
          getComputedStyle(small.querySelector(".widget-cover")!).pointerEvents === "none" &&
          !small.querySelector("button")!.disabled,
        "Loaded controls are available while the widget resizes",
      );
      const beforeLateContent = large.getBoundingClientRect().height;
      click(widgets.querySelector("[data-widget-extra]")!);
      check(
        Math.abs(large.getBoundingClientRect().height - beforeLateContent) < 1,
        "Late content does not snap the currently animated shell",
      );
      for (let frame = 0; frame < 100 && (resizing(small) || resizing(large)); frame++)
        await wait(16);
      await wait(360);
      check(
        !small.querySelector(".widget-cover") &&
          pieces.every(
            (piece) =>
              getComputedStyle(piece).filter === "none" &&
              getComputedStyle(piece).transform === "none",
          ) &&
          content.getAnimations({ subtree: true }).length === 0,
        "Fog reveal removes loading layers and releases every fragment's blur and transform",
      );
      check(
        !small.hasAttribute("data-resizing") &&
          small.style.height === "" &&
          !large.hasAttribute("data-resizing") &&
          large.style.height === "",
        "Completed widget resizes return to natural layout",
      );
      check(
        landingHeights.length > 3 &&
          Math.abs(landingHeights.at(-1)! - landingHeights.at(-2)!) < 0.5,
        "The spring settles to within half a pixel before returning to natural layout",
      );
      check(
        Math.abs(large.getBoundingClientRect().height - 550) < 1,
        "The spring follows late content to its actual final height before releasing it",
      );
      const gridHeights = [
        ...widgets.querySelectorAll<HTMLElement>("[data-widget-grid] > div"),
      ].map((element) => element.getBoundingClientRect().height);
      check(
        Math.abs(gridHeights[0] - gridHeights[1]) < 1,
        "Loaded grid widgets retain equal row heights",
      );
      const movesOneWay = (property: "height" | "top") =>
        spanningCards.every((_, index) => {
          const first = spanningFrames[0][index][property];
          const last = spanningFrames.at(-1)![index][property];
          const direction = Math.sign(last - first);
          return spanningFrames
            .slice(1)
            .every(
              (frame, step) =>
                (frame[index][property] - spanningFrames[step][index][property]) * direction >=
                -0.25,
            );
        });
      check(movesOneWay("height"), "Spanning-grid cards resize without reversing direction");
      check(movesOneWay("top"), "Grid rows move into place without gliding back and forth");
      check(
        spanningFrames
          .slice(1)
          .every((frame) => frame.every((card) => card.active === frame[0].active)) &&
          spanningCards.every(
            (card) => !card.hasAttribute("data-resizing") && card.style.height === "",
          ),
        "Interdependent grid cards release their heights together and stop resizing",
      );
      check(
        spanningCards.every(
          (card, index) =>
            Math.abs(card.getBoundingClientRect().height - [392, 246, 246, 134][index]) < 0.5,
        ),
        "Row-spanning cards settle at their actual automatic grid heights",
      );
      check(
        !widgets.querySelector("[data-widget-cached] > div")!.getAnimations().length,
        "Already loaded widgets do not replay the resize",
      );
      click(toggle);
      await wait(40);
      click(toggle);
      await setReduced(true);
      check(
        !resizing(large) && large.style.height === "",
        "Changing to reduced motion cancels the widget resize immediately",
      );
      click(toggle);
      await wait(40);
      click(toggle);
      check(!resizing(large), "Reduced motion shows the loaded widget size immediately");
      check(
        !small.querySelector(".widget-content")!.getAnimations({ subtree: true }).length,
        "Reduced motion skips content blur and movement",
      );
      await setReduced(false);
      click(toggle);
      await wait(40);
      click(toggle);
      widgets.style.width = "80%";
      await wait(40);
      check(
        !resizing(large) && large.style.height === "",
        "Width changes release widget sizing to responsive layout",
      );
      widgets.style.width = "";
      const expanded = fixture.querySelector<HTMLElement>("[data-expandable]")!;
      click(expanded.querySelector('[data-state="closed"] button')!);
      const firstExpanded = expanded.querySelector<HTMLElement>("[data-record-reveal]")!;
      check(firstExpanded.getAnimations().length === 1, "Disclosure fades newly revealed records");
      check(
        new DOMMatrix(getComputedStyle(firstExpanded).transform).isIdentity,
        "Record reveal has no spatial movement",
      );
      await wait(180);
      const page = fixture.querySelector<HTMLElement>("[data-pagination]")!;
      const existing = page.querySelector<HTMLElement>("[data-record-reveal]")!;
      const scrollBeforeAppend = window.scrollY;
      click(
        [...page.querySelectorAll("button")].find((button) =>
          button.textContent?.includes("Load more"),
        )!,
      );
      const pageRows = [...page.querySelectorAll<HTMLElement>("[data-record-reveal]")];
      check(
        pageRows.length === 3 &&
          pageRows[2].getAnimations().length === 1 &&
          existing.getAnimations().length === 0,
        "Pagination fades only appended records",
      );
      check(window.scrollY === scrollBeforeAppend, "Pagination preserves scroll position");
      await Promise.all(
        pageRows.flatMap((row) => row.getAnimations().map((animation) => animation.finished)),
      );
      const keyboardLoad = [...page.querySelectorAll("button")].find((button) =>
        button.textContent?.includes("Load more"),
      )!;
      flushSync(() => keyboardLoad.click());
      check(
        [...page.querySelectorAll<HTMLElement>("[data-record-reveal]")].every(
          (row) => row.getAnimations().length === 0,
        ),
        "Keyboard pagination shows records immediately",
      );
      const disclosure = expanded.querySelector("button")!;
      click(disclosure);
      flushSync(() => disclosure.click());
      check(
        [...expanded.querySelectorAll<HTMLElement>("[data-record-reveal]")].every(
          (row) => row.getAnimations().length === 0,
        ),
        "Keyboard disclosure shows records immediately",
      );
      click(page.querySelector("[data-filter]")!);
      check(
        [...page.querySelectorAll<HTMLElement>("[data-record-reveal]")].every(
          (row) => row.getAnimations().length === 0,
        ),
        "Filtering never replays record fades",
      );
      click(fixture.querySelector("[data-chart-update]")!);
      check(
        fixture.querySelector("[data-chart] .font-serif")?.textContent === "2",
        "Chart totals reflect updates immediately",
      );
      check(
        fixture.querySelectorAll("[data-chart] .recharts-pie-sector").length === 1,
        "Chart geometry is available immediately",
      );
      const trigger = fixture.querySelector("[data-attention-trigger]")!;
      click(trigger);
      await wait(50);
      const shell = fixture.querySelector<HTMLElement>('[role="region"]')!;
      const height = shell.getBoundingClientRect().height;
      click(trigger);
      const closingAnimation = shell.getAnimations()[0];
      const closingStart = parseFloat(
        String((closingAnimation.effect as KeyframeEffect).getKeyframes()[0].height),
      );
      check(
        Math.abs(closingStart - height) < 2 && Boolean(shell.querySelector("[data-attention-row]")),
        "Accordion closes from its current height and retains rows",
      );
      check(
        shell.inert && shell.getAttribute("aria-hidden") === "true",
        "Closing accordion records are excluded from interaction and accessibility",
      );
      await wait(40);
      const reversingHeight = shell.getBoundingClientRect().height;
      click(trigger);
      const openingStart = parseFloat(
        String((shell.getAnimations()[0].effect as KeyframeEffect).getKeyframes()[0].height),
      );
      check(
        Math.abs(openingStart - reversingHeight) < 2,
        "Accordion rapid reversal continues from its current height",
      );
      await setReduced(true);
      check(
        shell.getAnimations().length === 0,
        "Reduced motion cancels accordion height interpolation",
      );
      await setReduced(false);
      sessionStorage.removeItem("aura-notification-invitation:motion-fixture");
      const deferred = fixture.querySelector<HTMLElement>("[data-deferred-fixture]")!;
      deferred
        .querySelector(".widget-boundary")!
        .scrollIntoView({ block: "center", behavior: "instant" });
      click(deferred.querySelector("[data-deferred-start]")!);
      const deferredCard = deferred.querySelector<HTMLElement>(".widget-boundary")!;
      check(
        deferredCard.hasAttribute("data-motion-enter") && deferredCard.style.transform === "",
        "Widget cards retain GSAP entrance markers without moving the loading cover",
      );
      click(deferred.querySelector("[data-deferred-ready]")!);
      check(
        deferredCard.hasAttribute("data-resizing") && deferredCard.style.transform === "",
        "GSAP waits while the widget resize spring is active",
      );
      for (let frame = 0; frame < 120 && deferredCard.style.transform === ""; frame++)
        await wait(16);
      check(
        !deferredCard.hasAttribute("data-resizing") &&
          !deferredCard.querySelector(".widget-cover") &&
          deferredCard.style.transform !== "",
        "GSAP starts after resizing and the loading reveal finish",
      );
      await wait(450);
      check(
        deferredCard.style.transform === "" && deferredCard.style.opacity === "",
        "Deferred GSAP entrance releases its styles",
      );
      click(deferred.querySelector("[data-deferred-window]")!);
      click(deferred.querySelector("[data-deferred-ready]")!);
      for (let frame = 0; frame < 120 && deferredCard.hasAttribute("data-resizing"); frame++)
        await wait(16);
      await wait(100);
      check(
        deferredCard.style.transform === "",
        "The workflow window transition keeps GSAP queued after widget sizing settles",
      );
      click(deferred.querySelector("[data-deferred-midpoint]")!);
      await wait(30);
      check(
        deferredCard.style.transform !== "" && deferred.querySelector("[data-widget-transition]"),
        "Ready cards begin GSAP at the zoom midpoint while the window is still moving",
      );
      await wait(450);
      click(deferred.querySelector("[data-deferred-finish]")!);
      await wait(30);
      check(
        deferredCard.style.transform === "",
        "Finishing the zoom never replays the card entrance",
      );
      click(deferred.querySelector("[data-deferred-window]")!);
      click(deferred.querySelector("[data-deferred-midpoint]")!);
      await wait(40);
      click(deferred.querySelector("[data-deferred-ready]")!);
      click(deferred.querySelector("[data-deferred-finish]")!);
      await wait(1200);
      check(
        deferredCard.style.transform === "",
        "Data arriving after the zoom midpoint skips its GSAP entrance",
      );
      click(deferred.querySelector("[data-deferred-start]")!);
      click(deferred.querySelector("[data-deferred-unmount]")!);
      deferredCard.setAttribute("aria-busy", "false");
      deferredCard.setAttribute("data-ready", "true");
      await wait(50);
      check(
        deferredCard.style.transform === "",
        "Unmounting a waiting workflow cancels its queued GSAP work",
      );
      localStorage.removeItem("aura-notification-invitation:motion-fixture");
      click(fixture.querySelector("[data-show-invitation]")!);
      await wait(1540);
      const invite = document.querySelector<HTMLElement>(".pwa-notification-invite")!;
      const beforeDismiss = Number(getComputedStyle(invite).opacity);
      click([...invite.querySelectorAll("button")].find((button) => button.textContent === "No")!);
      check(
        Number(getComputedStyle(invite).opacity) <= beforeDismiss + 0.05,
        "Invitation dismissal during entrance does not reset opacity",
      );
      await wait(230);
      check(
        !document.querySelector(".pwa-notification-invite"),
        "Invitation is removed after its exit",
      );
      sessionStorage.removeItem("aura-notification-invitation:motion-fixture");
    } catch (error) {
      check(false, String(error));
    } finally {
      await setReduced(false);
      setRunning(false);
    }
  };
  return (
    <main className="mx-auto max-w-3xl p-8 font-sans">
      <h1 className="text-2xl">Motion regression check</h1>
      <p className="my-4">
        Synthetic content; simulated media changes. No account or network writes.
      </p>
      <button
        className="mb-6 rounded-xl bg-slate-900 px-5 py-3 text-white"
        disabled={running}
        onClick={run}
      >
        Run motion checks
      </button>
      <pre role="status" className="whitespace-pre-wrap text-sm">
        {results.join("\n")}
      </pre>
      {mounted && <Surface view={view} />}
      <InteractionFixtures key={fixtureVersion} />
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
