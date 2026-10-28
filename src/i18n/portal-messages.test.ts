import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import ts from "typescript";
import { locales, isLocale } from "./locales.ts";
import {
  portalCatalogs,
  translatePortal,
  portalLocale,
  formatPortalNumber,
  formatPortalRecurrence,
  portalErrorPresentation,
} from "./portal-messages.ts";
import { countCatalogs, formatPortalCount } from "./portal-counts.ts";
import { shellMessages } from "./shell-messages.ts";

test("lightweight shell messages preserve the portal translations", () => {
  for (const [message, titles] of Object.entries(shellMessages)) {
    for (const locale of Object.keys(locales) as (keyof typeof locales)[]) {
      assert.equal(titles[locale], translatePortal(locale, message));
    }
  }
});

test("every registered locale has complete message and plural catalogs", () => {
  const keys = Object.keys(portalCatalogs.en).sort();
  for (const locale of Object.keys(locales) as (keyof typeof locales)[]) {
    assert.deepEqual(Object.keys(portalCatalogs[locale]).sort(), keys);
    assert.deepEqual(
      Object.keys(countCatalogs[locale]).sort(),
      Object.keys(countCatalogs.en).sort(),
    );
    for (const [key, message] of Object.entries(portalCatalogs[locale])) {
      assert.ok(message.trim(), `Empty message: ${locale}/${key}`);
      for (const placeholder of message.match(/\{\w+\}/g) ?? []) {
        assert.ok(
          key.includes(placeholder),
          `Unknown placeholder ${placeholder}: ${locale}/${key}`,
        );
      }
    }
  }
});

test("Chinese recurrence and fallback messages are readable", () => {
  assert.equal(formatPortalRecurrence("zh", 1), "每周");
  assert.equal(formatPortalRecurrence("zh", 5), "每 5 周");
  assert.equal(formatPortalCount("zh", "students", 3), "3 名学生");
  assert.equal(translatePortal("zh", "Unknown message"), "Unknown message");
});

test("Russian recurring lessons keep correct number agreement in the whole phrase", () => {
  for (const [every, expected] of [
    [1, "Каждую неделю"],
    [2, "Интервал: 2 недели"],
    [5, "Интервал: 5 недель"],
    [11, "Интервал: 11 недель"],
    [21, "Интервал: 21 неделя"],
    [52, "Интервал: 52 недели"],
  ] as const)
    assert.equal(formatPortalRecurrence("ru", every), expected);
  assert.equal(formatPortalRecurrence("en", 1), "Weekly");
  assert.equal(formatPortalRecurrence("en", 5), "Every 5 weeks");
});

test("technical failures get a localized explanation while known validation and diagnostics survive", () => {
  const unknown = portalErrorPresentation(
    "ru",
    "Homework: Failed to fetch (HTTP 503)",
    "Could not load portal data",
  );
  assert.equal(unknown.message, "Не удалось загрузить данные портала");
  assert.equal(unknown.details, "Homework: Failed to fetch (HTTP 503)");
  assert.equal(
    portalErrorPresentation("ru", "Courses: Choose a new lesson date and time (HTTP 400)").message,
    "Выберите новую дату и время занятия",
  );
  assert.equal(
    portalErrorPresentation("ru", "New passwords do not match.").message,
    "Новые пароли не совпадают.",
  );
  assert.equal(
    portalErrorPresentation("ru", "Новые пароли не совпадают.").message,
    "Новые пароли не совпадают.",
  );
  assert.equal(
    portalErrorPresentation("ru", "Enter a non-negative amount with up to 0 decimal places for JPY")
      .message,
    "Введите сумму не меньше 0 для JPY, не более 0 знаков после точки.",
  );
});

test("portal source messages are registered, including certificate document controls", () => {
  const files = [
    ...["src/components/portal", "src/components/certificates"].flatMap((dir) =>
      readdirSync(dir)
        .filter((name) => name.endsWith(".tsx"))
        .map((name) => `${dir}/${name}`),
    ),
    "src/routes/login.tsx",
    "src/components/pwa/AccountSettingsDialog.tsx",
  ];
  for (const path of files) {
    const source = ts.createSourceFile(
      path,
      readFileSync(path, "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const visit = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        node.expression.getText(source) === "tr" &&
        ts.isStringLiteral(node.arguments[0])
      ) {
        assert.ok(
          Object.hasOwn(portalCatalogs.en, node.arguments[0].text),
          `${path}: ${node.arguments[0].text}`,
        );
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
});

test("translations interpolate values once and preserve unknown server text", () => {
  assert.equal(
    translatePortal("ru", "Good afternoon, {value0}.", { value0: "Alex" }),
    "Добрый день, Alex.",
  );
  assert.equal(
    translatePortal("ru", "Good afternoon, {value0}.", { value0: "{value1}" }),
    "Добрый день, {value1}.",
  );
  assert.equal(
    translatePortal("ru", "A teacher's original announcement"),
    "A teacher's original announcement",
  );
  assert.equal(translatePortal("ru", "constructor"), "constructor");
  assert.equal(translatePortal("ru", undefined), "");
});

test("locale validation and role scopes keep administrative learning views in English", () => {
  assert.ok(isLocale("ru"));
  assert.ok(!isLocale("fr"));
  assert.ok(!isLocale("constructor"));
  assert.equal(portalLocale("ru", "student", true), "ru");
  assert.equal(portalLocale("ru", "teacher", true), "ru");
  assert.equal(portalLocale("ru", "admin", true), "en");
  assert.equal(portalLocale("ru", "admin", false), "ru");
});

test("Russian plurals handle teens and compound counts, and English handles singular", () => {
  for (const [count, expected] of [
    [0, "0 занятий"],
    [1, "1 занятие"],
    [2, "2 занятия"],
    [5, "5 занятий"],
    [11, "11 занятий"],
    [21, "21 занятие"],
    [22, "22 занятия"],
    [25, "25 занятий"],
  ] as const) {
    assert.equal(formatPortalCount("ru", "lessons", count), expected);
  }
  assert.equal(formatPortalCount("en", "lessons", 1), "1 lesson");
  assert.equal(formatPortalCount("en", "lessons", 2), "2 lessons");
  assert.equal(formatPortalNumber("ru", 1234.5), new Intl.NumberFormat("ru-RU").format(1234.5));
});
