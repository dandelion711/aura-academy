import { maps, type PanelShape } from "./glass-panel-maps";
export type PanelRequest = {
  id: number;
  width: number;
  height: number;
  radius: number;
  density: number;
  shape: PanelShape;
};
export type PanelMaps = Awaited<ReturnType<typeof maps>>;
let queue = Promise.resolve();
self.onmessage = ({ data }: MessageEvent<PanelRequest>) => {
  queue = queue.then(async () => {
    try {
      const { id, width, height, radius, density, shape } = data;
      const result = await maps(width, height, radius, density, shape);
      self.postMessage({ id, result });
    } catch {
      self.postMessage({ id: data.id, error: true });
    }
  });
};
