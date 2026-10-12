import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { domainRedirectScript } from "./domain-redirect.ts";

const workerOrigin = "https://aura-academy.yaroslav-dolzhenkov.workers.dev";

function redirects(
  url: string,
  { display = "browser", standalone = false, referrer = "", mediaAvailable = true } = {},
) {
  const location = new URL(url);
  const destinations: string[] = [];
  runInNewContext(domainRedirectScript, {
    window: {
      location: {
        hostname: location.hostname,
        pathname: location.pathname,
        search: location.search,
        hash: location.hash,
        replace: (destination: string) => destinations.push(destination),
      },
      matchMedia: mediaAvailable
        ? (query: string) => ({ matches: query.includes(`(display-mode: ${display})`) })
        : undefined,
    },
    navigator: { standalone },
    document: { referrer },
  });
  return destinations;
}

test("browser migration preserves deep links and sign-in fragments", () => {
  assert.deepEqual(redirects(workerOrigin), ["https://aura-academy.uk/"]);
  assert.deepEqual(
    redirects(`${workerOrigin}/sign-in?next=%2Fportal%3Fview%3Dhomework#token=one-time-token`),
    ["https://aura-academy.uk/sign-in?next=%2Fportal%3Fview%3Dhomework#token=one-time-token"],
  );
  assert.deepEqual(redirects(`${workerOrigin}/verify/a%2Fb`), [
    "https://aura-academy.uk/verify/a%2Fb",
  ]);
});

test("installed PWA windows remain on the original origin in every supported display mode", () => {
  for (const display of ["standalone", "fullscreen", "minimal-ui", "window-controls-overlay"]) {
    assert.deepEqual(redirects(`${workerOrigin}/portal`, { display }), [], display);
  }
  assert.deepEqual(redirects(`${workerOrigin}/portal`, { standalone: true }), []);
  assert.deepEqual(
    redirects(`${workerOrigin}/portal`, { referrer: "android-app://uk.academy.aura" }),
    [],
  );
});

test("the destination, development and preview hosts never redirect", () => {
  for (const origin of [
    "https://aura-academy.uk",
    "http://localhost:8080",
    "https://127.0.0.1:8080",
    "https://test-student-aura-academy.yaroslav-dolzhenkov.workers.dev",
    "https://preview-aura-academy.yaroslav-dolzhenkov.workers.dev",
    "https://aura-academy.yaroslav-dolzhenkov.workers.dev.example.com",
  ]) {
    assert.deepEqual(redirects(`${origin}/portal`), [], origin);
  }
});

test("older browsers redirect while Apple standalone mode still stays on the old origin", () => {
  assert.deepEqual(redirects(`${workerOrigin}/login`, { mediaAvailable: false }), [
    "https://aura-academy.uk/login",
  ]);
  assert.deepEqual(
    redirects(`${workerOrigin}/portal`, { mediaAvailable: false, standalone: true }),
    [],
  );
});

test("URL contents cannot change the fixed destination origin", () => {
  for (const path of [
    "//example.com/portal",
    "/login?redirect=https://example.com",
    "/%2Fexample.com",
  ]) {
    const [destination] = redirects(workerOrigin + path);
    assert.equal(new URL(destination).origin, "https://aura-academy.uk");
  }
});
