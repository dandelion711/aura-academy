// Isolated analytics UI with synthetic reports; never contacts a live backend.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer } from "node:http";
import puppeteer from "puppeteer";

const output = await mkdtemp(path.join(tmpdir(), "aura-analytics-"));
const root = process.cwd();
await build({
  stdin: {
    contents: `import React from 'react'; import {createRoot} from 'react-dom/client';
      import AdminAnalytics from './src/components/portal/analytics/AdminAnalytics';
      createRoot(document.getElementById('root')).render(<AdminAnalytics demoMode={false} onNavigate={()=>{}}/>);`,
    loader: "tsx",
    resolveDir: root,
  },
  outfile: path.join(output, "app.js"),
  bundle: true,
  format: "esm",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "synthetic-analytics",
      setup(builder) {
        builder.onLoad({ filter: /src\/lib\/analytics\/api\.ts$/ }, () => ({
          contents: `import {demoAnalytics} from '${root}/src/lib/analytics/demo.ts';
          export async function loadAnalytics(query) {
            const report = demoAnalytics(query);
            if (location.search.includes('legacy')) delete report.summary.billingProjection;
            return report;
          }
          export async function loadRupRate() {throw new Error('No fixture rate');}`,
          loader: "ts",
          resolveDir: root,
        }));
        builder.onLoad({ filter: /src\/i18n\/PortalI18n\.tsx$/ }, () => ({
          contents: `export const usePortalI18n=()=>({intlLocale:'en-US',tr:(s)=>s});`,
          loader: "ts",
        }));
      },
    },
  ],
});
const server = createServer(async (req, res) => {
  if (req.url.startsWith("/app.")) {
    const css = req.url === "/app.css";
    res.setHeader("Content-Type", css ? "text/css" : "text/javascript");
    res.end(await readFile(path.join(output, css ? "app.css" : "app.js")));
  } else {
    res.setHeader("Content-Type", "text/html");
    res.end(
      '<link rel="stylesheet" href="/app.css"><div id="root"></div><script type="module" src="/app.js"></script>',
    );
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ headless: true, channel: "chrome" });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.evaluateOnNewDocument(() => localStorage.setItem("aura-portal-appearance", "glass"));
  for (const legacy of [false, true]) {
    await page.goto(`http://127.0.0.1:${server.address().port}/${legacy ? "?legacy" : ""}`);
    await page.waitForSelector("button.analytics-metric");
    await page.waitForFunction(
      () => document.querySelectorAll(".analytics-metric .lg-glass").length === 4,
    );
    assert.equal(await page.$$eval("button.analytics-metric", (nodes) => nodes.length), 4);
    const cards = await page.$$("button.analytics-metric");
    const before = await page.$eval(".analytics-metrics", (node) => node.innerText);
    for (const index of [0, 2, 3]) await cards[index].click();
    assert.equal(await page.$eval(".analytics-metrics", (node) => node.innerText), before);
    // Click the card's padding, outside its text.
    const box = await cards[1].boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height - 8);
    assert.match(await cards[1].evaluate((node) => node.innerText), /Billing projection/);
    assert.equal(await cards[1].evaluate((node) => node.getAttribute("aria-pressed")), "true");
    if (legacy) assert.match(await cards[1].evaluate((node) => node.innerText), /Unavailable/);
    await cards[1].focus();
    await page.keyboard.press("Enter");
    assert.match(await cards[1].evaluate((node) => node.innerText), /Tuition billed/);
    assert.deepEqual(errors, []);
  }
  console.log(
    "PASS: four Glisse buttons; full-card click and keyboard toggle; other cards unchanged; missing projection does not crash.",
  );
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
  await rm(output, { recursive: true, force: true });
}
