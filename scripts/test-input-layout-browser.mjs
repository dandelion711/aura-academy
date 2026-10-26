// Isolated Vite fixtures; no app server, sign-in, or backend requests required.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
const require = createRequire(import.meta.url);
const { chromium, webkit } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL("..", import.meta.url)),
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
  server: { host: "127.0.0.1", port: 0 },
});
await server.listen();
const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-input-layout";
mkdirSync(output, { recursive: true });
const failures = [];
try {
  for (const [name, engine] of [
    ["chromium", chromium],
    ["webkit", webkit],
  ]) {
    const browser = await engine.launch({
      headless: true,
      ...(name === "chromium"
        ? {
            executablePath:
              process.env.AURA_CHROME_PATH ||
              "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
          }
        : {}),
    });
    try {
      for (const width of [320, 360, 390, 430, 768, 1440]) {
        const page = await browser.newPage({
          viewport: { width, height: 900 },
          isMobile: width < 768,
          hasTouch: width < 768,
        });
        await page.goto(`${origin}/scripts/input-layout-check.html`);
        await page.getByRole("combobox", { name: "Programme" }).waitFor();
        await page.evaluate(() => document.fonts.ready);
        const issues = await page.evaluate(() => {
          const issues = [];
          for (const control of document.querySelectorAll(
            'input:not([type="checkbox"]), textarea, select, button[role="combobox"]',
          )) {
            const bounds = control.getBoundingClientRect();
            // Inline labels don't have a reliable bounding box; use the containing block.
            let parent = control.parentElement;
            while (getComputedStyle(parent).display === "inline") parent = parent.parentElement;
            const box = parent.getBoundingClientRect();
            if (
              bounds.left < box.left - 1 ||
              bounds.right > box.right + 1 ||
              bounds.right > innerWidth + 1
            ) {
              issues.push(
                `${control.tagName}:${control.getAttribute("type") || control.getAttribute("aria-label") || "native"} overflows (${Math.round(bounds.width)}px in ${Math.round(box.width)}px)`,
              );
            }
          }
          if (document.documentElement.scrollWidth > innerWidth)
            issues.push("Document scrolls horizontally");
          const checkbox = document.querySelector('[type="checkbox"]');
          if (checkbox.getBoundingClientRect().width > 24) issues.push("Checkbox sizing changed");
          const limited = document.querySelector('[aria-label="Limited width"]');
          if (limited.getBoundingClientRect().width > 160)
            issues.push("Explicit max-width overridden");
          return issues;
        });
        failures.push(...issues.map((issue) => `${name} ${width}px: ${issue}`));
        if (width === 320 || width === 390)
          await page.screenshot({ path: `${output}/${name}-${width}.png`, fullPage: true });
        await page.close();
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
assert.deepEqual(failures, [], failures.join("\n"));
console.log("Input layouts fit in Chromium and WebKit at 320, 360, 390, 430, 768 and 1440px.");
