import test from "node:test";
import assert from "node:assert/strict";
import { validateRates, latestRates } from "./rates.ts";
const now = Date.parse("2026-11-25T12:00:00Z"),
  row = { date: "2026-11-25", base: "USD", quote: "AED", rate: 3.6725 };
test("reference rates require a complete fresh unambiguous response", () => {
  assert.deepEqual(validateRates([row], "USD", ["AED"], now), [row]);
  for (const rows of [
    [],
    [row, row],
    [{ ...row, date: "2026-11-18" }],
    [{ ...row, date: "2026-11-26" }],
    [{ ...row, date: "2026-02-30" }],
    [{ ...row, base: "EUR" }],
    [{ ...row, rate: 0 }],
    [{ ...row, rate: Infinity }],
    [{ ...row, rate: "3.6" }],
  ])
    assert.throws(() => validateRates(rows, "USD", ["AED"], now));
  assert.throws(() => validateRates([row], "USD", ["AED", "EUR"], now));
});
test("rates fetch is cached, current-only, and contains no financial/customer information", async (t) => {
  const requests: string[] = [];
  const today = new Date().toISOString().slice(0, 10);
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, options?: RequestInit) => {
    requests.push(String(input));
    assert.equal(options?.credentials, "omit");
    return new Response(JSON.stringify([{ ...row, date: today }]));
  });
  const signal = new AbortController().signal;
  await latestRates("USD", ["USD", "AED"], signal);
  await latestRates("USD", ["AED"], signal);
  assert.equal(requests.length, 1);
  assert.equal(requests[0], "https://api.frankfurter.dev/v2/rates?base=USD&quotes=AED");
  await latestRates("USD", ["AED"], signal, true);
  assert.equal(requests.length, 2);
  assert.deepEqual(await latestRates("USD", ["USD"], signal), []);
});

test("RUP uses verified USD bridge in both directions", async (t) => {
  const date = new Date().toISOString().slice(0, 10);
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    const url = String(input);
    assert.ok(!url.includes("RUP"));
    return new Response(
      JSON.stringify([
        {
          date,
          base: url.includes("base=EUR") ? "EUR" : "USD",
          quote: url.includes("base=EUR") ? "USD" : "EUR",
          rate: url.includes("base=EUR") ? 1.2 : 0.8,
        },
      ]),
    );
  });
  const loader = async () => ({ date, base: "USD", quote: "RUP", rate: 16.1 });
  const signal = new AbortController().signal;
  assert.equal((await latestRates("EUR", ["RUP"], signal, true, loader))[0].rate, 16.1 * 1.2);
  assert.equal((await latestRates("RUP", ["EUR"], signal, true, loader))[0].rate, 0.8 / 16.1);
  await assert.rejects(
    latestRates("USD", ["RUP"], signal, true, async () => {
      throw Error("missing official rate");
    }),
    /missing official/,
  );
});
