// Real Chrome/LHCI integration against a local synthetic portal; no live account access.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import puppeteer from "puppeteer";
import { summarizeReports } from "./summary.mjs";
const require = createRequire(import.meta.url);
const authenticate = require("./auth.cjs");
const chromePath = process.env.CHROME_PATH;
assert.ok(chromePath, "Set CHROME_PATH to run the Lighthouse browser integration test.");
const categories = ["performance", "accessibility", "best-practices"];

test(
  "real Chrome login, reload persistence, role rejection, and LHCI collection",
  { timeout: 180_000 },
  async () => {
    let role = "student";
    let wrongRole = false;
    let transientProfile401 = false;
    let restoreDelayMs = 0;
    let loginCount = 0;
    let portalLoads = 0;
    let certificateLoads = 0;
    const server = createServer((req, res) => {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      const request = new URL(req.url, "http://localhost");
      const path = request.pathname;
      if (path === "/rest/v1/profiles") {
        if (transientProfile401) {
          transientProfile401 = false;
          res.statusCode = 401;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ code: "PGRST303", message: "JWT issued at future" }));
          return;
        }
        loginCount++;
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            id: "fixture",
            role: wrongRole ? "other" : role,
            email: `${role}@example.invalid`,
            status: "active",
          }),
        );
      } else if (path === "/login") {
        const destination =
          request.searchParams.get("returnTo") === "/certificates" ? "/certificates" : "/portal";
        const content =
          destination === "/certificates"
            ? '<main id="certificate-content" data-ready="true" aria-busy="false"><h1>Test certificates</h1>Academic records loaded.</main>'
            : '<div class="learning-workspace"><main id="portal-content"><h1>Test portal</h1><div class="widget-boundary" data-ready="true" aria-busy="false">Dashboard loaded.</div></main></div>';
        res.end(`<!doctype html><html lang="en"><head><title>Test login</title></head><body>
        <form><label for="email">Email</label><input id="email" type="email" required>
        <label for="password">Password</label><input id="password" type="password" required>
        <button type="submit">Sign in</button></form>
        <script>async function restore(){
          let res = await fetch('/rest/v1/profiles?id=eq.fixture');
          if (res.status === 401) {
            await new Promise(r => setTimeout(r, 150));
            res = await fetch('/rest/v1/profiles?id=eq.fixture');
          }
          await res.json(); localStorage.setItem('session','signed-in');
          history.pushState(null,'',${JSON.stringify(destination)}); document.body.innerHTML=${JSON.stringify(content)};
        }
        document.querySelector('form').onsubmit=async e=>{e.preventDefault();await restore()};
        if(localStorage.getItem('session')){
          if (${restoreDelayMs} > 0) setTimeout(restore, ${restoreDelayMs});
          else restore();
        }</script>
        </body></html>`);
      } else if (path === "/portal") {
        portalLoads++;
        res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <meta name="robots" content="noindex,nofollow"><title>Test portal</title></head><body>
        <script>if(!localStorage.getItem('session')) location.replace('/login');</script>
        <div class="learning-workspace"><main id="portal-content"><h1>Test portal</h1>
        <div class="widget-boundary" data-ready="true" data-failed="false" aria-busy="false"><p>Dashboard loaded.</p></div></main></div>
        </body></html>`);
      } else if (path === "/certificates") {
        certificateLoads++;
        res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <meta name="robots" content="noindex,nofollow"><title>Test certificates</title></head><body>
        <script>if(!localStorage.getItem('session')) location.replace('/login');</script>
        <main id="certificate-content" data-ready="true" data-failed="false" aria-busy="false"><h1>Certificate portal</h1><p>Academic records loaded.</p></main>
        </body></html>`);
      } else {
        res.statusCode = 404;
        res.end("Not found");
      }
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    // macOS resolves /var to /private/var in the child's cwd.
    const directory = realpathSync(mkdtempSync(join(tmpdir(), "aura-lhci-browser-")));
    const previous = {
      LHCI_PROFILE: process.env.LHCI_PROFILE,
      LHCI_EMAIL: process.env.LHCI_EMAIL,
      LHCI_PASSWORD: process.env.LHCI_PASSWORD,
    };
    let browser;
    try {
      browser = await puppeteer.launch({
        executablePath: chromePath,
        headless: true,
        args: ["--no-sandbox"],
      });
      for (role of ["student", "teacher", "admin"]) {
        Object.assign(process.env, {
          LHCI_PROFILE: role,
          LHCI_EMAIL: `${role}@example.invalid`,
          LHCI_PASSWORD: "synthetic-password",
        });
        const context = await browser.createBrowserContext();
        try {
          if (role === "student") transientProfile401 = true;
          await authenticate(context, { url: `${origin}/portal` });
          if (role === "teacher") restoreDelayMs = 300;
          await authenticate(context, { url: `${origin}/certificates` });
          restoreDelayMs = 0;
          if (role === "student") {
            const page = await context.newPage();
            await page.goto(`${origin}/certificates`);
            await page.evaluate(() => {
              const workspace = document.querySelector("#certificate-content");
              workspace.dataset.ready = "false";
              workspace.setAttribute("aria-busy", "true");
            });
            const ready = authenticate.waitForWorkspace(page, "/certificates");
            assert.equal(
              await Promise.race([ready.then(() => "ready"), delay(100, "waiting")]),
              "waiting",
            );
            await page.evaluate(() => {
              const workspace = document.querySelector("#certificate-content");
              workspace.dataset.ready = "true";
              workspace.setAttribute("aria-busy", "false");
              workspace.dataset.failed = "true";
            });
            assert.equal(
              await Promise.race([ready.then(() => "ready"), delay(100, "waiting")]),
              "waiting",
            );
            await page.evaluate(() => {
              document.querySelector("#certificate-content").dataset.failed = "false";
            });
            await ready;
            await page.close();
          }
        } finally {
          await context.close();
        }
      }
      assert.equal(loginCount, 6);
      assert.ok(certificateLoads >= 3, "each certificate workspace must survive a reload");
      assert.ok(portalLoads >= 3, "each login must survive a reload");
      wrongRole = true;
      const context = await browser.createBrowserContext();
      try {
        await assert.rejects(
          authenticate(context, { url: `${origin}/portal` }),
          /admin portal login/,
        );
      } finally {
        await context.close();
      }
      wrongRole = false;
      await browser.close();
      browser = null;

      // Exercise the actual LHCI PuppeteerManager, Chrome connection, collection, and export.
      role = "student";
      const config = {
        ci: {
          collect: {
            url: [`${origin}/portal`, `${origin}/certificates`],
            numberOfRuns: 1,
            chromePath,
            puppeteerScript: relative(
              directory,
              fileURLToPath(new URL("./auth.cjs", import.meta.url)),
            ),
            puppeteerLaunchOptions: { args: ["--no-sandbox"] },
            settings: { preset: "desktop", onlyCategories: categories, disableStorageReset: true },
          },
          upload: { target: "filesystem", outputDir: join(directory, "reports") },
        },
      };
      const configPath = join(directory, "lighthouserc.cjs");
      writeFileSync(configPath, `module.exports = ${JSON.stringify(config)};`);
      for (const command of ["collect", "upload"]) {
        await new Promise((resolve, reject) => {
          const child = spawn(
            process.execPath,
            [require.resolve("@lhci/cli/src/cli.js"), command, `--config=${configPath}`],
            {
              cwd: directory,
              env: {
                ...process.env,
                LHCI_PROFILE: role,
                LHCI_EMAIL: `${role}@example.invalid`,
                LHCI_PASSWORD: "synthetic-password",
              },
              stdio: ["ignore", "pipe", "pipe"],
              timeout: 120_000,
              killSignal: "SIGKILL",
            },
          );
          let output = "";
          child.stdout.on("data", (chunk) => {
            output += chunk;
          });
          child.stderr.on("data", (chunk) => {
            output += chunk;
          });
          child.on("error", reject);
          child.on("close", (code) =>
            code === 0 ? resolve() : reject(new Error(`LHCI ${command} failed: ${output}`)),
          );
        });
      }
      const manifest = JSON.parse(readFileSync(join(directory, "reports/manifest.json"), "utf8"));
      const reports = manifest.map((entry) => JSON.parse(readFileSync(entry.jsonPath, "utf8")));
      const summary = summarizeReports(
        reports,
        [`${origin}/portal`, `${origin}/certificates`],
        1,
        categories,
      );
      assert.deepEqual(summary.issues, []);
      assert.deepEqual(summary.pages[0].finalUrls, [`${origin}/portal`]);
      assert.deepEqual(summary.pages[1].finalUrls, [`${origin}/certificates`]);
      assert.equal(
        loginCount,
        9,
        "LHCI must verify the account for both URLs, including restored sessions",
      );
    } finally {
      if (browser) await browser.close();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      rmSync(directory, { recursive: true, force: true });
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  },
);
