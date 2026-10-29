import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";
import { loginMessages, translateLogin, loginErrorPresentation } from "./login-messages.ts";
import { portalErrorPresentation, translatePortal } from "./portal-messages.ts";

import { loadPortalCatalog } from "./portal-messages.ts";
await Promise.all([loadPortalCatalog("ru"), loadPortalCatalog("zh")]);

test("the small login catalog preserves copy for every supported language", () => {
  for (const [message, values] of Object.entries(loginMessages)) {
    for (const locale of ["en", "ru", "zh"] as const) {
      assert.equal(values[locale], translatePortal(locale, message));
      assert.equal(translateLogin(locale, message), values[locale]);
    }
  }
});

test("login labels and all role descriptions have lightweight translations", () => {
  const source = ts.createSourceFile(
    "login.tsx",
    readFileSync("src/routes/login.tsx", "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const check = (message: string) => {
    assert.ok(Object.hasOwn(loginMessages, message), `Missing login message: ${message}`);
  };
  const visit = (node: ts.Node) => {
    if (
      ts.isCallExpression(node) &&
      node.expression.getText(source) === "tr" &&
      ts.isStringLiteral(node.arguments[0])
    )
      check(node.arguments[0].text);
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === "roleCopy") {
      const roleMessages = (child: ts.Node) => {
        if (ts.isStringLiteral(child)) check(child.text);
        ts.forEachChild(child, roleMessages);
      };
      if (node.initializer) roleMessages(node.initializer);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
});

test("sign-in errors keep their translations and unknown failure diagnostics", () => {
  for (const locale of ["en", "ru", "zh"] as const) {
    for (const error of [
      "Invalid login credentials",
      "Session: Invalid login credentials (HTTP 400)",
      "Email not confirmed",
      "Your account profile could not be loaded.",
      "Your account is inactive. Contact an administrator for access.",
      "Your sign-in could not be restored. Reconnect and try again.",
      "Failed to fetch",
      "constructor",
      translateLogin(locale, "Invalid login credentials"),
    ]) {
      assert.deepEqual(
        loginErrorPresentation(locale, error),
        portalErrorPresentation(locale, error, "Unable to sign in."),
      );
    }
  }
});
