import assert from "node:assert/strict";
import test from "node:test";
import { buildInfoPlugin } from "../build-info.ts";

test("the client build identifies Cloudflare's commit rather than a different local Git checkout", () => {
  const previous = process.env.WORKERS_CI_COMMIT_SHA;
  process.env.WORKERS_CI_COMMIT_SHA = "c".repeat(40);
  const emitted = [];
  const context = { environment: { name: "client" }, emitFile: (file) => emitted.push(file) };
  try {
    buildInfoPlugin().generateBundle.call(context);
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].fileName, "build-info.json");
    const metadata = JSON.parse(emitted[0].source);
    assert.equal(metadata.commit, "c".repeat(40));
    assert.ok(Number.isFinite(Date.parse(metadata.builtAt)));
    emitted.length = 0;
    context.environment.name = "ssr";
    buildInfoPlugin().generateBundle.call(context);
    assert.equal(emitted.length, 0);
  } finally {
    if (previous === undefined) delete process.env.WORKERS_CI_COMMIT_SHA;
    else process.env.WORKERS_CI_COMMIT_SHA = previous;
  }
});
