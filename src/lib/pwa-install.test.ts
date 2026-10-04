import assert from "node:assert/strict";
import { test } from "node:test";
import { installGuide } from "./pwa-install.ts";

test("installation instructions distinguish Apple devices and their browsers", () => {
  assert.equal(installGuide("iPhone Version/18.0 Mobile Safari/604.1", "iPhone", 5), "ios");
  assert.equal(installGuide("Macintosh Version/18.0 Safari/605.1", "MacIntel", 5), "ios");
  assert.equal(installGuide("iPhone CriOS/130 Mobile Safari/604.1", "iPhone", 5), "ios-browser");
  assert.equal(installGuide("Macintosh Version/18.0 Safari/605.1", "MacIntel", 0), "mac-safari");
  assert.equal(installGuide("Macintosh Chrome/130 Safari/537.36", "MacIntel", 0), "desktop");
});

test("embedded and unsupported browsers have an escape route", () => {
  assert.equal(installGuide("iPhone Safari/604.1 Instagram", "iPhone", 5), "in-app");
  assert.equal(installGuide("Android; wv) Chrome/130", "Linux", 5), "in-app");
  assert.equal(installGuide("Android Firefox/130", "Linux", 5), "android");
  assert.equal(installGuide("Windows Firefox/130", "Win32", 0), "unsupported");
  assert.equal(installGuide("Windows Chrome/130 Edg/130", "Win32", 0), "desktop");
});
