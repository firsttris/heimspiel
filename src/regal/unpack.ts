// Eine Pappschachtel wird ausgepackt: Der Deckel klappt auf, Modul und Heft kommen oben heraus. Das Heft legt sich links daneben, das Modul davor.
import * as T from "three";

import { type Picture, booklet } from "./print";
import { smooth, smoother } from "./shape";
import type { Item, Page } from "./types";
import type { Kit, Unfolded } from "./unfold";

/** Dicke der Pappe. */
const BOARD = 0.012;
const GAP = 0.09;
/** So hoch ist das Heft mindestens, damit es vom Sofa aus zu lesen ist, und seine Breite dazu. */
const READABLE = 1.5;
const SHAPE = 0.72;

/** Maße des Hefts und die Breite von allem zusammen. */
export function unpacked({ depth }: Item["case"], tall: number) {
  const high = Math.max(READABLE, tall * 0.94);
  return { high, wide: high * SHAPE, across: high * SHAPE + GAP + depth };
}

export function unpack(kit: Kit, item: Item, tall: number, [cover, spine]: T.Material[], body: T.Material, picture: () => Picture | undefined, mural: () => Picture | undefined): Unfolded {
  const { width: w, depth: d } = item.case;
  const { high, wide, across } = unpacked(item.case, tall);
  let gone = false;
  let last: Page | undefined;
  let relief: [Picture, Picture] | undefined;
  const group = new T.Group();
  const box = new T.Group();
  group.add(box);

  /* ---------- Schachtel: außen bedruckt, innen graubraune Pappe ---------- */
  const cube = new T.BoxGeometry(1, 1, 1);
  const g = kit.context(512, 512);
  g.fillStyle = "#a8957a";
  g.fillRect(0, 0, 512, 512);
  g.globalAlpha = 0.5;
  g.globalCompositeOperation = "multiply";
  g.drawImage(kit.fibers, 0, 0, 512, 512);
  const fibers = kit.colored(g);
  const inner = new T.MeshStandardMaterial({ map: fibers, roughness: 0.95 });
  const dark = new T.MeshStandardMaterial({ map: fibers, roughness: 1, color: "#6a6a6a" });
  /** `out`: Seite des Würfels, die außen liegt (rechts, links, oben, unten, vorn, hinten). */
  const panel = (to: T.Object3D, size: [number, number, number], at: [number, number, number], out: number, lining = dark) => {
    const o = new T.Mesh(cube, Array.from({ length: 6 }, (_, i) => (i === out ? body : lining)));
    o.scale.set(...size);
    o.position.set(...at);
    o.renderOrder = 6;
    to.add(o);
    return o;
  };
  const [x, y, z] = [d / 2 - BOARD / 2, tall / 2 - BOARD / 2, w / 2 - BOARD / 2];
  panel(box, [d, tall, BOARD], [0, 0, z], 4);
  panel(box, [d, tall, BOARD], [0, 0, -z], 5);
  panel(box, [BOARD, tall, w - 2 * BOARD], [x, 0, 0], 0);
  panel(box, [BOARD, tall, w - 2 * BOARD], [-x, 0, 0], 1);
  panel(box, [d - 2 * BOARD, BOARD, w - 2 * BOARD], [0, -y, 0], 3);
  // Der Deckel hängt an der Rückwand, vorn die Lasche zum Einstecken; darunter zwei kleine Klappen an den Seiten.
  const lid = new T.Group();
  lid.position.set(0, tall / 2, -w / 2);
  box.add(lid);
  panel(lid, [d, BOARD, w - 0.002], [0, -BOARD / 2, w / 2], 2, inner);
  const tuck = new T.Group();
  tuck.position.set(0, -BOARD / 2, w - BOARD * 1.6);
  lid.add(tuck);
  panel(tuck, [d - 0.07, 0.13, BOARD * 0.8], [0, -0.065, 0], 4, inner);
  const flaps = [-1, 1].map((side) => {
    const flap = new T.Group();
    flap.position.set(side * (d / 2 - BOARD), tall / 2 - BOARD * 1.6, 0);
    const long = Math.min(0.26, d * 0.2);
    panel(flap, [long, BOARD * 0.8, w - 0.045], [(-side * long) / 2, 0, 0], 2, inner);
    box.add(flap);
    return { flap, side };
  });
  const print = (m: T.Material, across: number, up: number) => {
    const o = new T.Mesh(kit.plane, m);
    o.scale.set(across, up, 1);
    o.renderOrder = 7;
    box.add(o);
    return o;
  };
  print(cover, d - 0.008, tall).position.z = w / 2 + 0.0012;
  const edge = print(spine, w * 0.985, tall);
  edge.position.x = -d / 2 - 0.0012;
  edge.rotation.y = -Math.PI / 2;

  /* ---------- Heft ---------- */
  const sheet = kit.context(1100, Math.round(1100 / SHAPE));
  g.globalAlpha = 1;
  const page = kit.colored(sheet);
  page.anisotropy = 16;
  const paper = new T.MeshBasicMaterial({ map: page, transparent: true, toneMapped: false });
  const back = new T.MeshStandardMaterial({ color: "#d9d2c4", roughness: 0.8 });
  const book = new T.Group();
  const front = new T.Mesh(kit.plane, paper);
  const pages = new T.Mesh(cube, back);
  pages.scale.set(0.985, 0.985, 0.014);
  pages.position.z = -0.009;
  pages.renderOrder = 8;
  front.renderOrder = 9;
  book.add(pages, front);
  group.add(book);
  /** In der Schachtel muss es kleiner sein; auf dem Weg nach vorn fällt das nicht auf. */
  const fits = Math.min(1, (tall - 0.06) / high, (d - 0.06) / wide);

  /* ---------- Modul mit seinem Schatten auf der Schachtel ---------- */
  const cartridge = item.case.module ? kit.module(item.case.module, picture, item.name) : undefined;
  const soft = kit.context(256, 192);
  soft.filter = "blur(18px)";
  soft.fillStyle = "#000";
  soft.fillRect(46, 46, 164, 100);
  const softened = new T.CanvasTexture(soft.canvas);
  const shade = new T.Mesh(kit.plane, new T.MeshBasicMaterial({ map: softened, transparent: true, depthWrite: false, opacity: 0 }));
  shade.renderOrder = 8;
  group.add(shade);
  let size: [number, number] = [1, 0.7];
  let [open, starting] = [0, 0];
  if (cartridge) {
    group.add(cartridge.group);
    void cartridge.ready.then(([a, b]) => {
      // Nur so groß, dass vom Cover noch genug zu sehen ist.
      const k = Math.min(1, (d * 0.82) / a, (tall * 0.6) / b);
      cartridge.group.scale.setScalar(k);
      size = [a * k, b * k];
      place();
    }, () => undefined);
  }

  void kit.loose().then((p) => {
    if (gone) return;
    relief = p;
    if (last) write(last);
    kit.wake();
  }, () => undefined);
  const write = (next: Page) => {
    last = next;
    booklet(sheet, next, kit.fibers, relief, mural());
    page.needsUpdate = true;
  };

  /** Hohe Schachteln sinken weiter, damit oben nichts aus dem Bild läuft. */
  const sink = 0.34 + Math.max(0, tall - 1.36) * 0.6;
  /** Erst der Deckel, dann nach oben heraus, dann nach vorn an den Platz. */
  function place() {
    const up = smoother(0, 0.32, open);
    const rise = smoother(0.16, 0.56, open);
    const come = smoother(0.42, 1, open);
    lid.rotation.x = -2.05 * up;
    tuck.rotation.x = -0.5 * up;
    for (const { flap, side } of flaps) flap.rotation.z = side * -4.35 * smoother(0.06, 0.4, open);
    // Die Schachtel macht dabei Platz: Sie sinkt, neigt sich nach vorn und steht am Ende etwas weiter hinten.
    const dip = Math.sin(Math.PI * smooth(0.05, 0.95, open));
    box.position.set(0.02 * come, -sink * dip, -0.3 * come);
    box.rotation.set(0.34 * dip, -0.1 * come, 0);
    const out = (h: number) => tall / 2 + h / 2 - 0.02;
    const [, b] = size;
    if (cartridge) {
      const o = cartridge.group;
      const low = -tall / 2 + b / 2 + (tall > 1.5 ? 0.1 : -0.04);
      o.position.set(0.05 * come, (out(b) - sink * dip) * rise * (1 - come) + (low + 0.1 * starting) * come - sink * dip * (1 - rise), 0.02 + (w / 2 + 0.26 + 0.2 * starting) * come);
      o.rotation.set((0.34 * dip) * (1 - come) - 0.1 * come, -0.24 * come * (1 - 0.7 * starting), 0);
      cartridge.lit(0.35 + 0.65 * rise);
      shade.position.set(o.position.x + 0.05, low - 0.05, box.position.z + w / 2 + 0.012);
      shade.rotation.y = box.rotation.y;
      shade.scale.set(size[0] * 1.5, b * 1.7, 1);
      shade.material.opacity = 0.62 * smooth(0.55, 1, come);
    }
    // Das Heft kommt hinter dem Modul heraus und zieht nach links.
    const grown = (fits + (1 - fits) * come);
    const bookIn = -0.02 - 0.05;
    book.position.set(-(d / 2 + GAP + wide / 2) * come, (out(high * fits) - sink * dip) * rise * (1 - come) - sink * dip * (1 - rise), bookIn + 0.1 * come);
    book.rotation.set(0.34 * dip * (1 - come), 0.05 * come + 0.35 * Math.sin(Math.PI * come), 0.02 * come);
    book.scale.set(wide * grown, high * grown, 1);
    paper.color.setScalar(0.35 + 0.58 * rise);
  }
  place();

  return {
    group, across, pace: [1.45, 1.05], write,
    set(k) {
      open = k;
      place();
    },
    refresh() {
      cartridge?.refresh();
      if (last) write(last);
    },
    spin(_, out) {
      starting = out;
      place();
    },
    dispose() {
      gone = true;
      group.removeFromParent();
      cartridge?.dispose();
      [cube, inner, dark, fibers, page, paper, back, softened, shade.material].forEach((x) => x.dispose());
    },
  };
}
