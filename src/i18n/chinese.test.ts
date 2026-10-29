import assert from "node:assert/strict";
import { test } from "node:test";
import { translations } from "./translations.ts";
import { formatPortalCount } from "./portal-counts.ts";
import {
  portalCatalogs,
  translatePortal,
  formatPortalRecurrence,
  portalErrorPresentation,
} from "./portal-messages.ts";
import { portalLocale } from "./locales.ts";
import { notificationBody } from "../lib/notification-presentation.ts";

import { loadPortalCatalog } from "./portal-messages.ts";
await Promise.all([loadPortalCatalog("ru"), loadPortalCatalog("zh")]);

test("Chinese covers every catalog entry and preserves all interpolation values", () => {
  for (const [key, value] of Object.entries(portalCatalogs.zh!)) {
    // English plural suffixes and raw action tokens have no place in Chinese sentences.
    const omitted =
      key === "{value0} account{value1}"
        ? ["{value1}"]
        : key === "Could not {value0} account"
          ? ["{value0}"]
          : [];
    assert.deepEqual(
      (value.match(/\{\w+\}/g) ?? []).sort(),
      (key.match(/\{\w+\}/g) ?? []).filter((token) => !omitted.includes(token)).sort(),
      key,
    );
    assert.ok(!/[А-Яа-яЁё]/.test(value), key);
  }
  const shape = (value: unknown): unknown => {
    if (typeof value === "string") return "string";
    if (Array.isArray(value)) return value.map(shape);
    if (value && typeof value === "object")
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]));
    return value;
  };
  assert.deepEqual(shape(translations.zh), shape(translations.en));
});

test("Chinese counters, schedules, errors and role scopes work as complete phrases", () => {
  for (const count of [0, 1, 2, 11, 21])
    assert.equal(formatPortalCount("zh", "lessons", count), `${count}节课`);
  assert.equal(formatPortalCount("zh", "students", 2), "2位学员");
  assert.equal(formatPortalRecurrence("zh", 1), "每周");
  assert.equal(formatPortalRecurrence("zh", 3), "每3周");
  assert.equal(
    translatePortal("zh", "Good afternoon, {value0}.", { value0: "小林" }),
    "小林，下午好。",
  );
  assert.equal(portalErrorPresentation("zh", "Failed to fetch").message, "操作未完成，请重试。");
  assert.equal(portalLocale("zh", "student", true), "zh");
  assert.equal(portalLocale("zh", "teacher", true), "zh");
  assert.equal(portalLocale("zh", "admin", true), "en");
  assert.equal(portalLocale("zh", "admin", false), "zh");
});

test("Chinese evaluation notifications retain course context and original authored content", () => {
  assert.equal(
    notificationBody(
      {
        kind: "teacher_evaluation",
        body: "",
        target: { course_name: "汉语课程", evaluation: "final" },
      },
      "zh-CN",
    ),
    "汉语课程 · 期末考试。完成教师评价后，即可查看成绩。",
  );
  assert.equal(translatePortal("zh", "教师发布的原始公告"), "教师发布的原始公告");
});
