/*!
 * Adapted from Glisse 0.4.3 internal/refraction.ts. MIT License
 *
 * Copyright (c) 2026 Kelvin Zhang
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
/// <reference lib="webworker" />
export type PanelShape = {
  bezel?: number;
  thickness?: number;
  level: number;
  zoom: number;
  saturation: number;
};
const clamp$2 = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
async function dataUrl(canvas: OffscreenCanvas) {
  const blob = await canvas.convertToBlob();
  if (typeof FileReaderSync !== "undefined") return new FileReaderSync().readAsDataURL(blob);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
function profile(bezel: number, thickness: number) {
  const samples = /* @__PURE__ */ new Float32Array(128);
  let maximum = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = Math.max(0.001, i / (samples.length - 1));
    const surface = (1 - (1 - t) ** 4) ** 0.25;
    const incident = Math.atan((1 - t) ** 3 / surface ** 3);
    const refracted = Math.asin(Math.sin(incident) / 1.5);
    samples[i] = Math.tan(incident - refracted) * (thickness + surface * bezel);
    maximum = Math.max(maximum, samples[i]);
  }
  return {
    samples,
    maximum,
  };
}
export async function maps(
  width: number,
  height: number,
  radius: number,
  density: number,
  shape: PanelShape,
) {
  const selection = false;
  const bezel = shape.bezel ?? clamp$2(Math.min(width, height) * 0.12, 4, 10);
  const { samples, maximum } = profile(
    bezel,
    shape.thickness ?? clamp$2(Math.min(width, height) * 0.2, 8, 24),
  );
  const canvas = new OffscreenCanvas(Math.ceil(width * density), Math.ceil(height * density));
  canvas.width = Math.ceil(width * density);
  canvas.height = Math.ceil(height * density);
  const context = canvas.getContext("2d")!;
  const field = context.createImageData(canvas.width, canvas.height);
  const shine = context.createImageData(canvas.width, canvas.height);
  const magnify = shape.zoom > 1 ? context.createImageData(canvas.width, canvas.height) : void 0;
  const reach = Math.max(width, height) / 2;
  const direction = selection ? 1 : -1;
  // Inside this rectangle there is no displacement and the highlight rounds
  // to zero in the 8-bit map. Avoid corner normals and exponentials there.
  const interior = Math.max(radius, bezel, 4);
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      const px = ((x + 0.5) * width) / canvas.width - width / 2;
      const py = ((y + 0.5) * height) / canvas.height - height / 2;
      const i = (y * canvas.width + x) * 4;
      if (magnify) {
        magnify.data[i] = Math.round(127.5 - (px / reach) * 127.5);
        magnify.data[i + 1] = Math.round(127.5 - (py / reach) * 127.5);
        magnify.data[i + 2] = 128;
        magnify.data[i + 3] = 255;
      }
      if (Math.abs(px) < width / 2 - interior && Math.abs(py) < height / 2 - interior) {
        field.data[i] = field.data[i + 1] = field.data[i + 2] = 128;
        field.data[i + 3] = 255;
        shine.data[i] = shine.data[i + 1] = shine.data[i + 2] = 255;
        continue;
      }
      const qx = Math.abs(px) - (width / 2 - radius);
      const qy = Math.abs(py) - (height / 2 - radius);
      const ox = Math.max(qx, 0);
      const oy = Math.max(qy, 0);
      const length = Math.hypot(ox, oy);
      const distance = radius - (length + Math.min(Math.max(qx, qy), 0));
      const nx = length > 0 ? (ox / length) * Math.sign(px) : qx > qy ? Math.sign(px) : 0;
      const ny = length > 0 ? (oy / length) * Math.sign(py) : qx > qy ? 0 : Math.sign(py);
      let shift = 0;
      if (distance >= 0 && distance < bezel) {
        const sample = (distance / bezel) * (samples.length - 1);
        const lower = Math.floor(sample);
        const a = samples[lower];
        shift = a + (samples[Math.min(lower + 1, samples.length - 1)] - a) * (sample - lower);
      }
      field.data[i] = Math.round(127.5 + ((direction * nx * shift) / maximum) * 127.5);
      field.data[i + 1] = Math.round(127.5 + ((direction * ny * shift) / maximum) * 127.5);
      field.data[i + 2] = 128;
      field.data[i + 3] = 255;
      const light = -(nx + ny) * Math.SQRT1_2;
      const glint = Math.max(light, 0) ** 3;
      const reflected = Math.max(-light, 0) ** 3;
      shine.data[i] = shine.data[i + 1] = shine.data[i + 2] = 255;
      let alpha = 0;
      if (distance >= 0 && selection) {
        const bands = [0.18, 0.42, 0.66].map((centre) =>
          Math.exp(-(((distance - centre) / 0.22) ** 2)),
        );
        const peak = Math.max(...bands);
        alpha = peak * (0.06 + 0.8 * glint + 0.35 * reflected) * 0.85;
        for (let channel = 0; channel < 3; channel++)
          shine.data[i + channel] = Math.round(
            255 * (0.65 + 0.35 * (peak ? bands[channel] / peak : 0)),
          );
      } else if (distance >= 0) {
        const rim = Math.exp(-(((distance - 0.4) / 0.38) ** 2));
        const bloom = Math.exp(-((distance / (bezel * 0.22)) ** 2));
        alpha = rim * (0.045 + 0.52 * glint + 0.2 * reflected) + bloom * 0.02 * glint;
      }
      shine.data[i + 3] = Math.round(clamp$2(alpha, 0, 1) * 255);
    }
  context.putImageData(field, 0, 0);
  const displacement = await dataUrl(canvas);
  context.putImageData(shine, 0, 0);
  const highlight = await dataUrl(canvas);
  let zoom;
  if (magnify) {
    context.putImageData(magnify, 0, 0);
    zoom = {
      map: await dataUrl(canvas),
      scale: 2 * reach * (1 - 1 / shape.zoom),
    };
  }
  return {
    displacement,
    highlight,
    zoom,
    scale: maximum * 2 * shape.level,
  };
}
