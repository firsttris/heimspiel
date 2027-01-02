// Eine Pappschachtel wird ausgepackt: Der Deckel klappt auf, das Modul kommt oben heraus, die Schachtel dreht sich um und zeigt
// ihre Rückseite mit der Beschreibung, und das Modul stellt sich rechts daneben.
import * as T from "three";

import type { Picture } from "./print";
import { smooth, smoother } from "./shape";
import type { Item, Page } from "./types";
import type { Kit, Media, Unfolded } from "./unfold";

/** Dicke der Pappe. */
const BOARD = 0.012;
/** So weit steht das Modul rechts über die Schachtel hinaus; daneben, damit die Beschreibung frei bleibt. Breite Schachteln lassen weniger Platz. */
export const besideOf = ({ depth }: Item["case"]) => depth * (depth > 1.45 ? 0.5 : 0.6);
/** Bildpunkte je Einheit auf der Rückseite. */
const REAR_PX = 1000;
/** So viele Szenenbilder werden probiert. */
const SHOTS = 2;

/** Breite von Schachtel und Modul zusammen. */
export const unpacked = (c: Item["case"]) => c.depth + besideOf(c);

export function unpack(kit: Kit, item: Item, tall: number, [cover, spine]: T.Material[], body: T.Material, picture: () => Picture | undefined): Unfolded {
  const { width: w, depth: d } = item.case;
  const beside = besideOf(item.case);
  const [path, goal] = [new T.Vector3(), new T.Vector3()];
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
    const o = new T.Mesh(
      cube,
      Array.from({ length: 6 }, (_, i) => (i === out ? body : lining)),
    );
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
  const sheet = kit.context(Math.round(d * REAR_PX), Math.round(tall * REAR_PX));
  kit.rear(sheet, item, { title: item.name, label: "", lines: [], at: 0 }, []);
  const printed = kit.colored(sheet);
  printed.anisotropy = 16;
  const glossy = cover as T.MeshPhysicalMaterial;
  const behind = glossy.clone();
  behind.map = printed;
  const reverse = print(behind, d - 0.008, tall);
  reverse.position.z = -w / 2 - 0.0012;
  reverse.rotation.y = Math.PI;
  let gone = false;
  let written = "";
  const write = (page: Page) => {
    const key = JSON.stringify([page.title, page.text, page.facts, page.pictures]);
    if (key === written) return;
    written = key;
    const draw = (shots: Picture[]) => {
      if (gone || written !== key) return;
      kit.rear(sheet, item, page, shots);
      printed.needsUpdate = true;
      kit.wake();
    };
    draw([]);
    const urls = (page.pictures ?? []).slice(0, SHOTS);
    if (urls.length) void Promise.all(urls.map((u) => kit.picture(u))).then((all) => draw(all.filter((p): p is Picture => !!p)));
  };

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
  let media: Media | undefined;
  let [open, starting] = [0, 0];
  if (cartridge) {
    group.add(cartridge.group);
    void cartridge.ready.then(
      ([a, b]) => {
        // Nur so groß, dass es neben die Schachtel passt.
        const k = Math.min(1, (beside - 0.02) / a, (tall * 0.6) / b);
        cartridge.group.scale.setScalar(k);
        size = [a * k, b * k];
        media = { object: cartridge.group, wide: a, high: b, scale: k };
        place();
      },
      () => undefined,
    );
  }

  /** Hohe Schachteln sinken weiter, damit oben nichts aus dem Bild läuft. */
  const sink = 0.34 + Math.max(0, tall - 1.36) * 0.6;
  /** Erst der Deckel, dann ganz nach oben heraus. Solange das Modul oben schwebt, geht der Deckel zu und die Schachtel dreht sich um; dann kommt es herunter an den Platz. */
  function place() {
    const up = smoother(0, 0.2, open) - smoother(0.37, 0.5, open);
    const rise = smoother(0.1, 0.38, open);
    const turn = smoother(0.42, 0.84, open);
    const front = smoother(0.6, 0.84, open);
    const come = smoother(0.62, 1, open);
    const aside = smoother(0.22, 0.85, open);
    lid.rotation.x = -2.05 * up;
    tuck.rotation.x = -0.5 * up;
    for (const { flap, side } of flaps) flap.rotation.z = side * -4.35 * (smoother(0.04, 0.24, open) - smoother(0.33, 0.45, open));
    // Die Schachtel macht dabei Platz: Sie sinkt, neigt sich nach vorn und rückt nach links.
    const dip = Math.sin(Math.PI * smooth(0.05, 0.95, open));
    box.position.set(-beside * aside, -sink * dip, -0.22 * come - 0.5 * Math.sin(Math.PI * turn));
    box.rotation.set(0.3 * dip, Math.PI * turn + 0.06 * come, 0);
    Object.assign(behind, { envMapIntensity: glossy.envMapIntensity, clearcoat: glossy.clearcoat });
    behind.color.copy(glossy.color);
    const [a, b] = size;
    if (!cartridge) return;
    const o = cartridge.group;
    // Die Bahn aus der Schachtel heraus folgt ihrer Neigung.
    const out = (tall / 2 + b / 2 + 0.05) * rise;
    const tip = box.rotation.x;
    // Weiter vorn läge es bei hohen Schachteln sonst unter dem Bildrand.
    const low = -tall / 2 + b / 2 + Math.max(0, tall - 1.4) * 0.5;
    path.set(box.position.x, box.position.y + out * Math.cos(tip), box.position.z + out * Math.sin(tip));
    goal.set(d / 2 - a / 2, low + 0.1 * starting, 0.3 + w / 2 + 0.2 * starting);
    o.position.set(path.x + (goal.x - path.x) * come, path.y + (goal.y - path.y) * come, path.z + (goal.z + 0.12 - path.z) * front - 0.12 * come);
    o.rotation.set(tip * (1 - come) - 0.06 * come, -0.2 * come * (1 - 0.7 * starting), 0);
    cartridge.lit(0.35 + 0.65 * rise);
    shade.position.set(o.position.x - 0.05, low - 0.04, box.position.z + w / 2 + 0.03);
    shade.rotation.y = 0.06 * come;
    shade.scale.set(a * 1.4, b * 1.6, 1);
    shade.material.opacity = 0.5 * smooth(0.6, 1, come);
  }
  place();

  return {
    group,
    across: unpacked(item.case),
    pace: [2, 1.5],
    media: () => media,
    write,
    set(k) {
      open = k;
      place();
    },
    refresh() {
      cartridge?.refresh();
    },
    spin(_, out) {
      starting = out;
      place();
    },
    dispose() {
      gone = true;
      group.removeFromParent();
      cartridge?.dispose();
      [cube, inner, dark, fibers, softened, shade.material, printed, behind].forEach((x) => x.dispose());
    },
  };
}
