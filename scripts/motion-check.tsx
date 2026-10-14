/* eslint-disable react-refresh/only-export-components -- Standalone development harness entry. */
// Development-only regression harness. See docs/portal-design-motion.md for setup.
// Simulates live media-query changes without changing the user's OS preference.
import React, { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { usePageEntrance } from "../src/hooks/use-page-entrance";
import { useNavigationIndicator } from "../src/hooks/use-navigation-indicator";
import { I18nProvider } from "../src/i18n/I18nProvider";
import {
  ExpandableDataSection,
  PaginatedDataSection,
} from "../src/components/portal/ExpandableDataSection";
import { StatusMixChart } from "../src/components/portal/StatusMixChart";
import { NotificationInvitation } from "../src/components/pwa/NotificationInvitation";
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

function InteractionFixtures() {
  const [attention, setAttention] = useState("");
  const [count, setCount] = useState(1);
  const [filtered, setFiltered] = useState(false);
  const [invitation, setInvitation] = useState(false);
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
    const go = (value: number) => flushSync(() => setView(value));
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
      await wait(180);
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
