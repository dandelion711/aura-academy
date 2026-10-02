// Development-only regression harness. See docs/portal-design-motion.md for setup.
// Simulates live media-query changes without changing the user's OS preference.
import React, { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { usePageEntrance } from "../src/hooks/use-page-entrance";
import { useNavigationIndicator } from "../src/hooks/use-navigation-indicator";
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
        <div data-motion-enter className="portal-card p-6">
          Readable records — view {view}
          <div className="mt-4 h-2 bg-slate-100">
            <div data-motion-progress className="h-full bg-emerald-500" style={{ width: "75%" }} />
          </div>
        </div>
      </div>
    </div>
  );
}

function App() {
  const [view, setView] = useState(0);
  const [mounted, setMounted] = useState(true);
  const [results, setResults] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const run = async () => {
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
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
