// Run against the production build so Vite loads the dashboard CSS separately.
import assert from "node:assert/strict";
import puppeteer from "puppeteer";

const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:5194";
const browser = await puppeteer.launch({ channel: "chrome" });
try {
  for (const scenario of ["normal", "temporary", "persistent"]) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setBypassServiceWorker(true);
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem("aura-preview-session", "student");
      localStorage.setItem("gou-locale", "en");
    });
    let documents = 0;
    let blocked = 0;
    let failing = scenario !== "normal";
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents++;
      if (failing && /\/StudentPortal-[\w-]+\.css$/.test(request.url())) {
        blocked++;
        failing = scenario === "persistent";
        void request.abort();
      } else {
        void request.continue();
      }
    });
    await page.goto(origin + "/portal?view=overview", { waitUntil: "domcontentloaded" });
    if (scenario === "persistent") {
      await page.waitForFunction(
        () =>
          !document.querySelector(".aura-startup-overlay") &&
          document.body.innerText.includes("Something went wrong"),
      );
      assert.equal(documents, 2);
      failing = false;
      await page.click("::-p-text(Try again)");
    }
    await page.waitForSelector('[data-widget-open="homework"]', { visible: true });
    assert.equal(documents, { normal: 1, temporary: 2, persistent: 3 }[scenario]);
    assert.equal(blocked, documents - 1);
    assert.equal(new URL(page.url()).search, "?view=overview");
    assert.equal(
      await page.evaluate(() => sessionStorage.getItem("aura-student-preview-retry")),
      null,
    );
    console.log(scenario, "passed");
    await context.close();
  }
} finally {
  await browser.close();
}
