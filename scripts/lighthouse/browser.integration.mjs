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
    let loginCount = 0;
    let portalLoads = 0;
    const server = createServer((req, res) => {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      const path = new URL(req.url, "http://localhost").pathname;
      if (path === "/rest/v1/profiles") {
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
        res.end(`<!doctype html><html lang="en"><head><title>Test login</title></head><body>
        <form><label for="email">Email</label><input id="email" type="email" required>
        <label for="password">Password</label><input id="password" type="password" required>
        <button type="submit">Sign in</button></form>
        <script>document.querySelector('form').onsubmit=async e=>{e.preventDefault();
          await (await fetch('/rest/v1/profiles?id=eq.fixture')).json(); localStorage.setItem('session','signed-in');
          history.pushState(null,'','/portal'); document.body.innerHTML='<div class="learning-workspace"><main id="portal-content"><h1>Test portal</h1><div class="widget-boundary" data-ready="true" aria-busy="false">Dashboard loaded.</div></main></div>';};</script>
        </body></html>`);
      } else if (path === "/portal") {
        portalLoads++;
        res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <meta name="robots" content="noindex,nofollow"><title>Test portal</title></head><body>
        <script>if(!localStorage.getItem('session')) location.replace('/login');</script>
        <div class="learning-workspace"><main id="portal-content"><h1>Test portal</h1>
        <div class="widget-boundary" data-ready="true" data-failed="false" aria-busy="false"><p>Dashboard loaded.</p></div></main></div>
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
          await authenticate(context, { url: `${origin}/portal` });
        } finally {
          await context.close();
        }
      }
      assert.equal(loginCount, 3);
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
            url: [`${origin}/portal`],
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
      const summary = summarizeReports(reports, [`${origin}/portal`], 1, categories);
      assert.deepEqual(summary.issues, []);
      assert.deepEqual(summary.pages[0].finalUrls, [`${origin}/portal`]);
      assert.equal(loginCount, 5, "LHCI must execute its own login hook");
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
