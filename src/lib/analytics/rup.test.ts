import test from "node:test";
import assert from "node:assert/strict";
import { parseRupRate } from "./rup.ts";
const html =
  "Official exchange rate</h8><h8>c&nbsp;03.11.2026</h8><table><tr><td><h12>USD</h12></td><td width='10%'><h12>16.1000</h12></td></tr></table>";
test("official RUP parser requires dated fresh positive USD quote and allows next-day timezone quotes", () => {
  assert.equal(parseRupRate(html, Date.parse("2026-11-03T12:00Z")).rate, 16.1);
  assert.equal(parseRupRate(html, Date.parse("2026-11-02T22:30Z")).rate, 16.1);
  for (const value of [
    html.replace("16.1000", "0"),
    html.replace("USD", "RUB"),
    html.replace("03.11.2026", "01.10.2026"),
    html.replace("03.11.2026", "05.11.2026"),
    html.replace("03.11.2026", "31.11.2026"),
  ])
    assert.throws(() => parseRupRate(value, Date.parse("2026-11-03T12:00Z")));
});
