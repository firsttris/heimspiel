// Eine aufgeklappte Hülle: rechts liegt die Scheibe, links steckt das Heft mit den Folgen.
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { type Ctx, HOLE, PRINT, booklet, disc, molded } from "./print";
import type { Item, Page } from "./types";

/** Ganz flach läge sie wie ein Blatt da. */
const WIDE_OPEN = Math.PI - 0.2;

type Pair = [HTMLImageElement, HTMLImageElement];
export interface Inside { tray: Pair; lid: Pair; clip: Pair; paper: Pair; /** Schon fertig umgerechnet. */ glare: HTMLCanvasElement }
export interface Kit {
  plane: T.PlaneGeometry;
  context: (w: number, h: number) => Ctx;
  colored: (g: Ctx) => T.CanvasTexture;
  /** Die gerechneten Bilder vom Inneren einer Hülle, je Licht und Glanz. */
  inside: (kind: "dvd" | "blu") => Promise<Inside>;
  /** Körnung des Papiers. */
  fibers: HTMLCanvasElement;
  wake: () => void;
}
/** Blu-ray-Hüllen sind im Verhältnis höher. */
export const insideOf = (c: Item["case"]) => (c.height / c.depth > 1.46 ? "blu" : "dvd");
export interface Unfolded {
  /** Die Scheibenhälfte steht in der Mitte der Gruppe, x zeigt nach rechts, z nach vorn. */
  group: T.Group;
  /** 0 zu, 1 offen. */
  set: (open: number) => void;
  write: (page: Page) => void;
  /** Cover oder Szenenbild sind erst nach dem Aufklappen angekommen. */
  refresh: () => void;
  spin: (by: number) => void;
  dispose: () => void;
}

export function unfold(kit: Kit, item: Item, tall: number, cover: T.Material, body: T.Material, picture: () => HTMLImageElement | undefined, mural: () => HTMLImageElement | undefined): Unfolded {
  const { width: w, depth: d, band, foot } = item.case;
  let gone = false;
  let last: Page | undefined;
  let relief: Pair | undefined;
  const group = new T.Group();
  const lid = new T.Group();
  lid.position.x = -d / 2;
  group.add(lid);
  const shell = new RoundedBoxGeometry(d, tall, w / 2, 3, Math.min(0.03, w * 0.12));
  const half = (to: T.Group, x: number, z: number) => {
    const o = new T.Mesh(shell, body);
    o.position.set(x, 0, z);
    o.renderOrder = 6;
    to.add(o);
  };
  half(group, 0, -w / 4);
  half(lid, d / 2, w / 4);
  const flat = (to: T.Group, m: T.Material, wide: number, high: number, x: number, z: number, order: number) => {
    const o = new T.Mesh(kit.plane, m);
    o.scale.set(wide, high, 1);
    o.position.set(x, 0, z);
    o.renderOrder = order;
    to.add(o);
    return o;
  };
  flat(lid, cover, d - 0.05, tall - band - foot, d / 2, w / 2 + 0.0012, 7).position.y = (foot - band) / 2;

  const bed = kit.context(1024, Math.round((1024 * tall) / d));
  const top = kit.context(1024, bed.canvas.height);
  const clip = kit.context(200, 300);
  const round = kit.context(900, 900);
  const shine = kit.context(900, 900);
  const wide = d * 0.9;
  const long = tall * 0.935;
  const sheet = kit.context(1100, Math.round((1100 * long) / wide));
  for (const g of [bed, top]) {
    g.fillStyle = item.case.plastic;
    g.fillRect(0, 0, 1024, g.canvas.height);
  }
  disc(round, item, picture());
  const textures = [bed, top, clip, round, shine, sheet].map(kit.colored);
  textures.forEach((t) => (t.anisotropy = 16));
  const basic = (map: T.Texture, transparent = false) => new T.MeshBasicMaterial({ map, transparent, depthWrite: !transparent, toneMapped: false });
  const [trayed, lidded, clipped, printed, glared, paper] = textures.map((t, i) => basic(t, i === 2 || i >= 4));
  const materials = [trayed, lidded, clipped, printed, glared, paper];
  void kit.inside(insideOf(item.case)).then((p) => {
    if (gone) return;
    molded(bed, item.case.plastic, p.tray[0], p.tray[1]);
    molded(top, item.case.plastic, p.lid[0], p.lid[1]);
    molded(clip, item.case.plastic, p.clip[0], p.clip[1]);
    shine.drawImage(p.glare, 0, 0);
    textures.slice(0, 5).forEach((t) => (t.needsUpdate = true));
    relief = p.paper;
    if (last) write(last);
    kit.wake();
  }, () => undefined);

  flat(group, trayed, d - 0.012, tall - 0.012, 0, 0.0015, 7);
  flat(lid, lidded, d - 0.012, tall - 0.012, d / 2, -0.0015, 7).rotation.y = Math.PI;
  flat(lid, paper, wide, long, d / 2, -0.006, 8).rotation.y = Math.PI;
  const clips = [0.27, -0.27].map((k) => k * tall);
  for (const y of clips) {
    const o = flat(lid, clipped, 0.125, 0.25, d - 0.035 - 0.0625, -0.012, 9);
    o.position.y = y;
    o.rotation.y = Math.PI;
  }
  // Die Scheibe: unten der Druck, der sich dreht, darüber der Glanz, der stehen bleibt.
  const r = (0.6 * d) / 1.32;
  const rings = [new T.RingGeometry(r * PRINT, r * 0.985, 128), new T.RingGeometry(r * HOLE, r, 128)];
  const [plate] = rings.map((ring, i) => {
    const o = new T.Mesh(ring, i ? glared : printed);
    o.position.z = 0.014 + i * 0.002;
    o.renderOrder = 8 + i;
    group.add(o);
    return o;
  });
  let turned = 0;

  const write = (page: Page) => {
    last = page;
    booklet(sheet, page, kit.fibers, relief, mural());
    textures[5].needsUpdate = true;
  };

  return {
    group,
    set(open) {
      lid.rotation.y = -WIDE_OPEN * open;
      plate.rotation.z = 1.3 * (1 - open) - turned;
      // Zu liegt innen alles im Dunkeln.
      for (const m of materials) m.color.setScalar((0.3 + 0.7 * open) * (m === paper ? 0.93 : 1));
    },
    write,
    refresh() {
      disc(round, item, picture());
      textures[3].needsUpdate = true;
      if (last) write(last);
    },
    spin: (by) => void (turned += by),
    dispose() {
      gone = true;
      group.removeFromParent();
      [shell, ...rings, ...materials, ...textures].forEach((x) => x.dispose());
    },
  };
}
