// Synthetic sessions and intercepted requests only; no production reads or writes.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { emptyState } from "../src/lib/course-platform/domain.ts";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
assert.ok(backend, "Local backend URL is required for interception");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-portal-writing";
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const locale of ["en", "ru"]) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    await context.routeWebSocket("**", (socket) => socket.close());
    const profile = {
      id: "20000000-0000-4000-8000-000000000001",
      role: "teacher",
      full_name: "Writing Test",
      email: "writing@example.invalid",
      status: "active",
    };
    const user = {
      id: profile.id,
      email: profile.email,
      aud: "authenticated",
      role: "authenticated",
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    };
    const expiry = Math.floor(Date.now() / 1000) + 3600;
    const jwt =
      [
        { alg: "HS256", typ: "JWT" },
        { sub: profile.id, aud: "authenticated", role: "authenticated", exp: expiry },
      ]
        .map((value) => Buffer.from(JSON.stringify(value)).toString("base64url"))
        .join(".") + ".test";
    const session = {
      access_token: jwt,
      refresh_token: "synthetic-refresh",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: expiry,
      user,
    };
    let reportMode = "pending",
      releaseReports;
    const reportsReleased = new Promise((resolve) => {
      releaseReports = resolve;
    });
    let verificationFailure = null,
      emailConfirmationRequired = true,
      updateCalls = 0,
      markAllCalls = 0;
    await context.route(`${backend}/**`, async (route) => {
      const request = route.request(),
        url = new URL(request.url());
      const send = (body, status = 200, total = 0) =>
        route.fulfill({
          status,
          contentType: "application/json",
          headers: {
            "content-range": total ? `0-${total - 1}/${total}` : "*/0",
            "access-control-allow-origin": "*",
            "access-control-expose-headers": "content-range, x-supabase-api-version",
            "x-supabase-api-version": "2024-01-01",
          },
          body: JSON.stringify(body),
        });
      if (request.method() === "OPTIONS") return send({});
      if (url.pathname === "/auth/v1/token") {
        if (verificationFailure) return send(verificationFailure, verificationFailure.status);
        return send(session);
      }
      if (url.pathname === "/auth/v1/user") {
        if (request.method() === "PUT") {
          updateCalls++;
          return send(
            emailConfirmationRequired ? user : { ...user, email: request.postDataJSON().email },
          );
        }
        return send(user);
      }
      if (url.pathname === "/rest/v1/profiles")
        return send(url.searchParams.has("id") ? profile : []);
      if (url.pathname.includes("/functions/v1/course-platform"))
        return send({
          state: emptyState(),
          balances: [],
          people: [],
          identities: {},
          now: new Date().toISOString(),
        });
      if (url.pathname.endsWith("/monthly_report_progress")) {
        if (reportMode === "pending") await reportsReleased;
        return reportMode === "failure"
          ? send({ message: "Fixture service unavailable" }, 503)
          : send([]);
      }
      if (url.pathname.endsWith("/notifications")) {
        if (request.method() === "HEAD") return send([], 200, 3);
        const filtered = url.searchParams.get("kind") === "eq.homework";
        const rows = filtered
          ? []
          : [1, 2, 3].map((n) => ({
              id: `notification-${n}`,
              kind: "payment",
              title: `Payment ${n}`,
              body: "Fixture payment",
              target: { view: "payments" },
              created_at: new Date().toISOString(),
              read_at: null,
              resolved_at: null,
            }));
        return send(rows, 200, rows.length);
      }
      if (url.pathname.endsWith("/mark_notifications_read")) {
        assert.equal(request.postDataJSON().p_id, null, "Bulk action spans all notification types");
        markAllCalls++;
        return send({});
      }
      return send([]);
    });
    const key = `sb-${new URL(backend).hostname.split(".")[0]}-auth-token`;
    await context.addInitScript(
      ({ key, session, locale }) => {
        localStorage.setItem(key, JSON.stringify(session));
        localStorage.setItem("gou-locale", locale);
      },
      { key, session, locale },
    );
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/portal`);
    const copy =
      locale === "ru"
        ? {
            checking: "Проверяем, какие оценки ещё нужно отправить…",
            failed: "Не удалось проверить, какие оценки ещё нужно отправить.",
            ready: "Нет незаполненной посещаемости и неотправленных оценок.",
            retry: "Попробовать снова",
            notifications: "Уведомления",
            filter: "Тип уведомления",
            unread: "Только непрочитанные",
            noUnread: "Нет непрочитанных уведомлений этого типа.",
            allRead: "Отметить все уведомления прочитанными",
            bell: "Открыть уведомления. Непрочитанных: 3.",
            settings: "Настройки",
            account: "Настройки аккаунта",
            changeEmail: "Изменить почту",
            newEmail: "Новая электронная почта",
            currentPassword: "Текущий пароль",
            wrongPassword: "Текущий пароль неверен.",
            unverified: "Не удалось проверить текущий пароль. Попробуйте ещё раз.",
            confirm: "Подтвердите новый адрес",
            changed: "Адрес изменён",
          }
        : {
            checking: "Checking evaluation progress…",
            failed: "Could not check evaluation progress.",
            ready: "No outstanding attendance or evaluations.",
            retry: "Try again",
            notifications: "Notifications",
            filter: "Notification type",
            unread: "Unread only",
            noUnread: "No unread notifications of this type.",
            allRead: "Mark all notifications as read",
            bell: "Open notifications. Unread: 3.",
            settings: "Settings",
            account: "Account settings",
            changeEmail: "Change email",
            newEmail: "New email address",
            currentPassword: "Current password",
            wrongPassword: "Your current password is incorrect.",
            unverified: "Could not verify your current password. Try again.",
            confirm: "Confirm your new email address",
            changed: "Email address changed",
          };
    await page.getByText(copy.checking, { exact: true }).waitFor();
    assert.equal(
      await page.getByText(copy.ready, { exact: true }).count(),
      0,
      "Pending data must not imply completion",
    );
    reportMode = "failure";
    releaseReports();
    await page.getByText(copy.failed, { exact: true }).first().waitFor();
    assert.equal(
      await page.getByText(copy.ready, { exact: true }).count(),
      0,
      "Failed data must not imply completion",
    );
    reportMode = "success";
    await page.getByRole("button", { name: copy.retry, exact: true }).click();
    await page.getByText(copy.ready, { exact: true }).waitFor();
    await page.getByRole("button", { name: copy.bell, exact: true }).waitFor();
    await page.goto(`${origin}/portal?view=notifications`);
    await page.getByRole("heading", { name: copy.notifications, exact: true }).waitFor();
    await page.getByLabel(copy.filter, { exact: true }).selectOption("homework");
    await page.getByLabel(copy.unread, { exact: true }).check();
    await page.getByText(copy.noUnread, { exact: true }).waitFor();
    await page.getByRole("button", { name: copy.bell, exact: true }).waitFor();
    const markAllResponse = page.waitForResponse((response) =>
      response.url().endsWith("/mark_notifications_read"),
    );
    await page.getByRole("button", { name: copy.allRead, exact: true }).click();
    await markAllResponse;
    assert.equal(markAllCalls, 1);
    const openEmail = async () => {
      await page
        .getByRole("button", {
          name: locale === "ru" ? "Ваш аккаунт" : "Your account",
          exact: true,
        })
        .click();
      await page.getByRole("menuitem", { name: copy.settings, exact: true }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("button", { name: copy.account, exact: false }).click();
      await dialog.getByRole("button", { name: new RegExp(`^${copy.changeEmail}`) }).click();
      await dialog.getByLabel(copy.newEmail, { exact: true }).fill("new@example.invalid");
      await dialog.getByLabel(copy.currentPassword, { exact: true }).fill("synthetic-password");
      return dialog;
    };
    const dialog = await openEmail();
    for (const [failure, message] of [
      [{ code: "unexpected_failure", msg: "Fixture timeout", status: 503 }, copy.unverified],
      [
        { code: "invalid_credentials", msg: "Invalid login credentials", status: 400 },
        copy.wrongPassword,
      ],
    ]) {
      verificationFailure = failure;
      await dialog.getByRole("button", { name: copy.changeEmail, exact: true }).click();
      await page.getByText(message, { exact: true }).waitFor();
      assert.equal(updateCalls, 0, "Failed verification cannot update credentials");
    }
    verificationFailure = null;
    await dialog.getByRole("button", { name: copy.changeEmail, exact: true }).click();
    await page.getByText(copy.confirm, { exact: true }).waitFor();
    assert.equal(updateCalls, 1);
    emailConfirmationRequired = false;
    const readyDialog = await openEmail();
    await readyDialog.getByRole("button", { name: copy.changeEmail, exact: true }).click();
    await page.getByText(copy.changed, { exact: true }).waitFor();
    assert.equal(updateCalls, 2);
    await page.screenshot({ path: `${output}/${locale}-notifications.png`, fullPage: true });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      `${locale}: copy must fit mobile`,
    );
    assert.deepEqual(errors, []);
    await context.close();
    console.log(
      `${locale}: report pending/failure/retry, filtered unread state, accessible count, bulk scope, password error causes and both email outcomes passed`,
    );
  }
} catch (failure) {
  for (const context of browser.contexts())
    for (const page of context.pages()) {
      console.error("Failure URL:", page.url());
      console.error(
        "Button labels:",
        await page
          .locator("header button")
          .evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label"))),
      );
      console.error(
        await page
          .locator("body")
          .innerText()
          .catch(() => "No page body"),
      );
      await page.screenshot({ path: `${output}/failure.png`, fullPage: true }).catch(() => {});
    }
  throw failure;
} finally {
  await browser.close();
}
