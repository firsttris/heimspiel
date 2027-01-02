// Eine aufgeklappte Hülle: rechts liegt die Scheibe oder die Spielkarte, links steckt das Heft.
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import type { Dock } from "./dock";
import type { Model } from "./modelle";
import { type Ctx, type Picture, HOLE, PRINT, booklet, disc, gameCard, molded } from "./print";
import type { Item, Page } from "./types";

/** Ganz flach läge sie wie ein Blatt da. */
const WIDE_OPEN = Math.PI - 0.2;

type Pair = [Picture, Picture];
export interface Inside {
  tray: Pair;
  lid: Pair;
  clip: Pair;
  paper: Pair;
  /** Nur wo eine Spielkarte steckt. */
  card?: Pair;
  /** Schon fertig umgerechnet. */
  glare: HTMLCanvasElement;
}
export interface Kit {
  plane: T.PlaneGeometry;
  context: (w: number, h: number) => Ctx;
  colored: (g: Ctx) => T.CanvasTexture;
  /** Die gerechneten Bilder vom Inneren einer Hülle, je Licht und Glanz. */
  inside: (kind: Kind) => Promise<Inside>;
  /** Ein Modul, fertig beklebt; `picture` liefert das Cover. */
  module: (name: string, picture: () => Picture | undefined, title: string) => Cartridge;
  /** Druckt die Rückseite einer Pappschachtel. */
  rear: (g: Ctx, item: Item, page: Page, shots: Picture[]) => void;
  picture: (url: string) => Promise<Picture | undefined>;
  /** Körnung des Papiers. */
  fibers: HTMLCanvasElement;
  wake: () => void;
}
/** Was beim Start in die Konsole wandert: sein Maß ohne Skalierung und wie groß es vorher daliegt. */
export interface Media {
  object: T.Object3D;
  wide: number;
  high: number;
  scale: number;
}
export interface Cartridge {
  group: T.Group;
  /** Kommt, sobald das Modell geladen ist. */
  ready: Promise<Model["size"]>;
  /** 0 dunkel, 1 im vollen Licht. */
  lit: (k: number) => void;
  /** Das Cover ist erst jetzt angekommen. */
  refresh: () => void;
  /** Klappe oder Schublade: 0 zu, 1 offen. */
  open?: (k: number) => void;
  dispose: () => void;
}
/** Höhe zu Breite der gerechneten Schalen. */
const SHAPES = { cd: 1, dvd: 1.439, blu: 1.479, spiel: 1.546 };
export type Kind = keyof typeof SHAPES | "switch" | "modul";
/** Die Schale, die der Form am nächsten kommt. */
export function insideOf(c: Item["case"]): Kind {
  if (c.holds === "card") return "switch";
  if (c.holds === "module" && !c.card) return "modul";
  const off = (k: Kind) => Math.abs(SHAPES[k as keyof typeof SHAPES] - c.height / c.depth);
  return (Object.keys(SHAPES) as Kind[]).reduce((a, b) => (off(b) < off(a) ? b : a));
}
/** Wo die Spielkarte in der gerechneten Schale steckt, siehe tools/regal/schale.py. */
const SLOT = { w: 0.38 / 1.32, h: 0.56 / 2.117, y: 0.42 / 2.117 };
/** Wo das Modul in seiner Schale liegt. */
const BED = { w: 1.13 / 1.32, y: 0.06 / 1.9 };
export interface Unfolded {
  /** Die Scheibenhälfte steht in der Mitte der Gruppe, x zeigt nach rechts, z nach vorn. */
  group: T.Group;
  /** Breite, die alles zusammen braucht. */
  across: number;
  /** Dauer des Aufklappens im Verhältnis zu einer gewöhnlichen Hülle. */
  pace?: [open: number, close: number];
  media?: () => Media | undefined;
  dock?: Dock;
  /** 0 zu, 1 offen. */
  set: (open: number) => void;
  write: (page: Page) => void;
  /** Cover oder Szenenbild sind erst nach dem Aufklappen angekommen. */
  refresh: () => void;
  /** Etwas läuft an: Die Scheibe dreht sich um `by`, die Spielkarte kommt um `out` von 0 bis 1 heraus. */
  spin: (by: number, out: number) => void;
  dispose: () => void;
}

export function unfold(kit: Kit, item: Item, tall: number, cover: T.Material, body: T.Material, word: T.Material, picture: () => Picture | undefined, mural: () => Picture | undefined): Unfolded {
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
  if (item.case.word) flat(lid, word, Math.min(0.8, d * 0.86), Math.min(0.069, d * 0.074), d / 2, w / 2 + 0.002, 8).position.y = tall / 2 - band / 2 - 0.004;

  const bed = kit.context(1024, Math.round((1024 * tall) / d));
  const top = kit.context(1024, bed.canvas.height);
  const clip = kit.context(200, 300);
  const small = item.case.holds === "card";
  const cartridge = item.case.holds === "module" && item.case.module ? kit.module(item.case.module, picture, item.name) : undefined;
  const round = small ? kit.context(512, Math.round((512 * 0.56) / 0.38)) : kit.context(900, 900);
  const shine = small ? kit.context(1, 1) : kit.context(900, 900);
  const wide = d * 0.9;
  const long = tall * 0.935;
  const sheet = kit.context(1100, Math.round((1100 * long) / wide));
  for (const g of [bed, top]) {
    g.fillStyle = item.case.plastic;
    g.fillRect(0, 0, 1024, g.canvas.height);
  }
  let card: Pair | undefined;
  const print = () => {
    if (cartridge) cartridge.refresh();
    else if (!small) disc(round, item, picture());
    else if (card) gameCard(round, card[0], card[1], picture());
  };
  print();
  const textures = [bed, top, clip, round, shine, sheet].map(kit.colored);
  textures.forEach((t) => (t.anisotropy = 16));
  const basic = (map: T.Texture, transparent = false) => new T.MeshBasicMaterial({ map, transparent, depthWrite: !transparent, toneMapped: false });
  const [trayed, lidded, clipped, printed, glared, paper] = textures.map((t, i) => basic(t, i === 2 || i >= 4 || (small && i === 3)));
  const materials = [trayed, lidded, clipped, printed, glared, paper];
  void kit.inside(insideOf(item.case)).then(
    (p) => {
      if (gone) return;
      molded(bed, item.case.plastic, p.tray[0], p.tray[1], !small && !cartridge);
      molded(top, item.case.plastic, p.lid[0], p.lid[1]);
      molded(clip, item.case.plastic, p.clip[0], p.clip[1]);
      card = p.card;
      if (small) print();
      else if (!cartridge) shine.drawImage(p.glare, 0, 0);
      textures.slice(0, 5).forEach((t) => (t.needsUpdate = true));
      relief = p.paper;
      if (last) write(last);
      kit.wake();
    },
    () => undefined,
  );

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
  const rings = small || cartridge ? [] : [new T.RingGeometry(r * PRINT, r * 0.985, 128), new T.RingGeometry(r * HOLE, r, 128)];
  /** Scheibe oder Spielkarte; so lässt sie sich auch herausnehmen. */
  const loose = new T.Group();
  if (!cartridge) group.add(loose);
  const [plate]: (T.Mesh | undefined)[] = small
    ? [flat(loose, printed, SLOT.w * d, SLOT.h * tall, 0, 0.012, 9)]
    : rings.map((ring, i) => {
        const o = new T.Mesh(ring, i ? glared : printed);
        o.position.z = i * 0.002;
        o.renderOrder = 8 + i;
        loose.add(o);
        return o;
      });
  if (small && plate) plate.position.set(0, 0, 0);
  /** Das Modul liegt im Schacht, zur Hälfte versenkt. */
  const lay = (out: number) => {
    cartridge?.group.position.set(0, BED.y * tall + 0.1 * out, 0.045 + 0.3 * out);
    cartridge?.group.rotation.set(0, 0, 0);
    loose.rotation.set(0, 0, 0);
    if (small) loose.position.set(0, SLOT.y * tall + 0.2 * out * tall, 0.012 + 0.22 * out);
    else loose.position.set(0, 0, 0.014);
  };
  let media: Media | undefined;
  lay(0);
  if (!cartridge) media = small ? { object: loose, wide: SLOT.w * d, high: SLOT.h * tall, scale: 1 } : { object: loose, wide: 2 * r, high: 2 * r, scale: 1 };
  else {
    group.add(cartridge.group);
    void cartridge.ready.then(
      ([wide, high]) => {
        const scale = (BED.w * d * 0.985) / wide;
        cartridge.group.scale.setScalar(scale);
        media = { object: cartridge.group, wide, high, scale };
      },
      () => undefined,
    );
  }
  let turned = 0;

  const write = (page: Page) => {
    last = page;
    booklet(sheet, page, kit.fibers, relief, mural());
    textures[5].needsUpdate = true;
  };

  return {
    group,
    across: 2 * d,
    media: () => media,
    set(open) {
      lid.rotation.y = -WIDE_OPEN * open;
      cartridge?.lit(0.3 + 0.7 * open);
      if (plate && !small) plate.rotation.z = 1.3 * (1 - open) - turned;
      // Zu liegt innen alles im Dunkeln.
      for (const m of materials) m.color.setScalar((0.3 + 0.7 * open) * (m === paper ? 0.93 : 1));
    },
    write,
    refresh() {
      print();
      textures[3].needsUpdate = true;
      if (last) write(last);
    },
    spin(by, out) {
      turned += by;
      lay(out);
    },
    dispose() {
      gone = true;
      group.removeFromParent();
      cartridge?.dispose();
      [shell, ...rings, ...materials, ...textures].forEach((x) => x.dispose());
    },
  };
}
