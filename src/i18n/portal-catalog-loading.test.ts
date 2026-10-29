import assert from "node:assert/strict";
import test from "node:test";
import { loadPortalCatalog, portalCatalogs, translatePortal } from "./portal-messages.ts";

test("English is ready without loading either optional full portal catalog", () => {
  assert.deepEqual(Object.keys(portalCatalogs), ["en"]);
  assert.equal(translatePortal("en", "Certificate portal"), "Certificates");
});

test("concurrent catalog requests share one load and leave other languages deferred", async () => {
  const first = loadPortalCatalog("ru");
  assert.equal(loadPortalCatalog("ru"), first);
  await first;
  assert.ok(portalCatalogs.ru);
  assert.equal(portalCatalogs.zh, undefined);
  assert.equal(translatePortal("ru", "Weekly"), "Каждую неделю");
  await loadPortalCatalog("zh");
  assert.equal(translatePortal("zh", "Weekly"), "每周");
  const catalog = portalCatalogs.zh;
  await loadPortalCatalog("zh");
  assert.equal(portalCatalogs.zh, catalog);
});
