// Compare raw pixels against installed Glisse, without PNG encoding or a GPU.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
class Canvas {
  getContext() {
    return {
      createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: (image) => {
        this.pixels = image.data;
      },
    };
  }
  constructor(width, height) {
    this.width = width;
    this.height = height;
  }
  toDataURL() {
    return this.pixels.slice();
  }
  async convertToBlob() {
    return this.toDataURL();
  }
}
const source = ts.transpileModule(readFileSync("src/lib/glass-panel-maps.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const current = new Function(
  "exports",
  "OffscreenCanvas",
  "FileReaderSync",
  `${source}; return exports.maps;`,
)(
  {},
  Canvas,
  class {
    readAsDataURL(value) {
      return value;
    }
  },
);
const upstream = readFileSync("node_modules/glisse/dist/index.js", "utf8");
const optics = upstream.slice(
  upstream.indexOf("function profile(bezel, thickness)"),
  upstream.indexOf("function lens(width, height, radius"),
);
const original = (density) =>
  new Function(
    "document",
    "devicePixelRatio",
    `const clamp$2=(v,min,max)=>Math.min(max,Math.max(min,v)); ${optics}; return maps;`,
  )({ createElement: () => new Canvas() }, density);
let cases = 0;
for (const density of [1, 1.5, 2])
  for (const [width, height, radius] of [
    [358, 300, 28],
    [288, 220, 28],
    [704, 400, 28],
    [44, 44, 22],
    [101, 73, 0],
    [111, 85, 9],
  ]) {
    for (const shape of [
      { level: 1, zoom: 1, saturation: 1 },
      { level: 1.5, zoom: 1.2, saturation: 1, bezel: 2, thickness: 12 },
      { level: 1, zoom: 1, saturation: 1, bezel: 30 },
    ]) {
      assert.deepEqual(
        await current(width, height, radius, density, shape),
        original(density)(width, height, radius, false, shape),
      );
      cases++;
    }
  }
const times = { before: [], after: [] };
const shape = { level: 1, zoom: 1, saturation: 1 };
const before = original(2);
for (let run = 0; run < 9; run++)
  for (const name of run % 2 ? ["after", "before"] : ["before", "after"]) {
    const start = performance.now();
    if (name === "before") before(358, 300, 28, false, shape);
    else await current(358, 300, 28, 2, shape);
    if (run > 1) times[name].push(performance.now() - start);
  }
const median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
console.log(
  JSON.stringify(
    {
      pixelIdenticalCases: cases,
      rasterMedianMs: { before: median(times.before), after: median(times.after) },
      note: "Raw map generation only; excludes PNG encoding, browser rendering, and device GPU.",
    },
    null,
    2,
  ),
);
