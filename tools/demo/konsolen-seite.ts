// Fotografiert die eigenen Modelle der Vitrine freigestellt, für die Bilder im Karussell und im Raster.
import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { drawing, loadModel } from "../../src/regal/modelle";
import { grainMap, plastic } from "../../src/regal/vitrine";

const W = 960;
const H = 720;
/** Konsolen, neben denen ihr Controller liegt; wie PADS in src/konsolen.ts. */
const PADS = "nes snes n64 gc genesis saturn dreamcast psx ps2".split(" ");

async function foto(id: string): Promise<string> {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(2);
  renderer.setSize(W, H);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new T.Scene();
  const studio = new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  const grain = grainMap();
  const key = new T.DirectionalLight(0xfff1e0, 2.2);
  key.position.set(-3, 5, 4);
  const rim = new T.DirectionalLight(0x9fc0ff, 1.4);
  rim.position.set(5, 2, -3);
  scene.add(key, rim);

  const build = async (name: string, kind: string) => {
    const model = await loadModel(window, `/medien/regal/${name}.bin`);
    const group = new T.Group();
    const light = { studio } as Parameters<typeof plastic>[0];
    const material = plastic(light, grain, model.half, { value: 1 });
    const body = new T.Mesh(model.body, material);
    body.frustumCulled = false;
    body.scale.setScalar(model.half);
    group.add(body);
    for (const p of model.prints) {
      const ink = drawing(kind, p);
      if (!ink || ink.needs) continue;
      const canvas = document.createElement("canvas");
      canvas.height = 128;
      canvas.width = Math.round(128 * p.ratio);
      ink.draw(canvas.getContext("2d")!, canvas.width, canvas.height);
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 8;
      group.add(new T.Mesh(p.shape, new T.MeshStandardMaterial({ map, transparent: true, roughness: 0.5, envMap: studio, polygonOffset: true, polygonOffsetFactor: -2 })));
    }
    return group;
  };

  const all = new T.Group();
  const console_ = await build(`konsole-${id}`, id);
  all.add(console_);
  if (PADS.includes(id)) {
    const pad = await build(`controller-${id}`, id);
    const box = new T.Box3().setFromObject(console_);
    const own = new T.Box3().setFromObject(pad);
    pad.position.set(box.max.x - (own.max.x - own.min.x) * 0.15, box.min.y - own.min.y, box.max.z - own.min.z + 0.05 * (box.max.z - box.min.z));
    all.add(pad);
  }
  all.rotation.y = -0.38;
  scene.add(all);

  const box = new T.Box3().setFromObject(all, true);
  const center = box.getCenter(new T.Vector3());
  const camera = new T.PerspectiveCamera(20, W / H, 0.01, 200);
  const from = new T.Vector3(0, 0.52, 1).normalize();
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new T.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
  // So nah heran, bis alles gerade noch im Bild ist.
  let distance = box.getSize(new T.Vector3()).length() * 6;
  for (let step = 0; step < 24; step++) {
    camera.position.copy(center).addScaledVector(from, distance);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    const seen = corners.map((c) => c.clone().project(camera));
    const span = Math.max(...seen.map((c) => Math.max(Math.abs(c.x), Math.abs(c.y))));
    distance *= 0.35 + 0.65 * (span / 0.98);
  }
  renderer.render(scene, camera);

  // Auf das zuschneiden, was zu sehen ist.
  const full = document.createElement("canvas");
  full.width = W * 2;
  full.height = H * 2;
  const g = full.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(renderer.domElement, 0, 0);
  const { data } = g.getImageData(0, 0, full.width, full.height);
  let [x0, y0, x1, y1] = [full.width, full.height, 0, 0];
  for (let y = 0; y < full.height; y++) for (let x = 0; x < full.width; x++) if (data[(y * full.width + x) * 4 + 3] > 8) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  const out = document.createElement("canvas");
  out.width = 900;
  out.height = Math.round((900 * (y1 - y0)) / (x1 - x0));
  out.getContext("2d")!.drawImage(full, x0, y0, x1 - x0, y1 - y0, 0, 0, out.width, out.height);
  renderer.dispose();
  return out.toDataURL("image/webp", 0.92).split(",")[1];
}
Object.assign(window, { foto });
