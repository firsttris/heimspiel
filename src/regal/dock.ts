// Beim Start kommt das Gerät dazu, Modul oder Scheibe wandert hinein, und seine Lampe geht an.
import * as T from "three";

import { DOCK_MS, smoother } from "./shape";
import type { Media } from "./unfold";

type Three = [number, number, number];
/** Alles in Maßen des Konsolenmodells: Boden bei 0, vorn ist +z. */
interface Slot {
  /** Mitte der Öffnung; bei Deckel und Schublade die Stelle, an der die Scheibe liegt. */
  at: Three;
  /** So breit ist das Modul darin, und so tief verschwindet es (Anteil seiner Höhe). */
  wide: number;
  deep: number;
  /** Nach hinten geneigt, wie Handhelds in ihrem Halter stehen. */
  lean?: number;
  /** Kommt flach von vorn statt aufrecht von oben. */
  flat?: boolean;
  /** Wird unter den Deckel oder auf die Schublade gelegt; die fährt so weit heraus. */
  laid?: boolean;
  slide?: number;
  /** Sonst eine eigene Lage und Richtung nach außen. */
  pose?: T.Quaternion;
  way?: T.Vector3;
  /** Kleiner als sonst, damit alles im Bild bleibt. */
  small?: number;
  /** Höher als sonst, wenn die Lade tief sitzt. */
  lift?: number;
  lamp?: Three;
  color?: string;
}
const LEAN = (12 * Math.PI) / 180;
/** Ein Punkt auf einem geneigten Handheld: rechts, hoch ab der Mitte, nach vorn; wie `spot` in tools/regal/formen.py. */
const spot = (high: number, u: number, v: number, w: number): Three => [u, 0.03 + (v + high / 2) * Math.cos(LEAN) + w * Math.sin(LEAN), w * Math.cos(LEAN) - (v + high / 2) * Math.sin(LEAN)];
const [RED, GREEN, AMBER, BLUE] = ["#ff3a22", "#5dff4a", "#ffa02e", "#4a9bff"];
const X = new T.Vector3(1, 0, 0);
const Y = new T.Vector3(0, 1, 0);
const HALF = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI);
/** Die Wii steht gekippt und gedreht in ihrem Ständer, siehe `world` in tools/regal/konsolen/wii.py. */
const WII = new T.Quaternion().setFromAxisAngle(Y, (-32 * Math.PI) / 180).multiply(new T.Quaternion().setFromAxisAngle(X, (-7 * Math.PI) / 180));
const wii = (x: number, y: number, z: number): Three =>
  new T.Vector3(x, y, z)
    .applyQuaternion(WII)
    .add(new T.Vector3(0, 0.3, 0))
    .toArray();
/** Hinter dem Bildschirm von DS und 3DS. */
const BEHIND: Pick<Slot, "at" | "wide" | "deep" | "lean" | "small"> = { small: 0.8, at: [0, 0.8, -0.75], wide: 0.42, deep: 1.05, lean: (22 * Math.PI) / 180 };
const SLOTS: Record<string, Slot> = {
  n64: { at: [0, 0.66, -0.385], wide: 1.16, deep: 0.3, lamp: [0, 0.165, 0.78], color: RED },
  snes: { at: [0, 0.665, -0.3], wide: 1.16, deep: 0.3, lamp: [0.53, 0.63, 0.92], color: RED },
  genesis: { at: [0.42, 0.52, -0.52], wide: 0.86, deep: 0.3, lamp: [0.42, 0.57, 0.365], color: RED },
  mastersystem: { at: [0.48, 0.54, -0.46], wide: 0.74, deep: 0.3 },
  sega32x: { at: [0, 0.92, -0.46], wide: 0.82, deep: 0.3, small: 0.95, lamp: [0, 0.485, 0.66], color: RED },
  gb: { at: spot(1.48, 0, 0.74, -0.08), wide: 0.62, deep: 0.8, small: 0.88, lean: LEAN, lamp: spot(1.48, -0.315, 0.37, 0.155), color: RED },
  gbc: { at: spot(1.335, 0, 0.667, -0.07), wide: 0.58, deep: 0.8, small: 0.88, lean: LEAN, lamp: spot(1.335, -0.282, 0.37, 0.13), color: RED },
  gba: { at: spot(0.82, 0, 0.395, -0.05), wide: 0.62, deep: 0.62, lean: LEAN, lamp: spot(0.82, 0.6, 0.215, 0.135), color: GREEN },
  gamegear: { at: spot(1.12, 0, 0.555, -0.09), wide: 0.66, deep: 0.7, lean: LEAN, lamp: spot(1.12, -0.51, 0.225, 0.18), color: RED },
  dos: { at: [0.65, 0.335, 0.352], wide: 0.5, deep: 0.86, flat: true, lamp: [0.42, 0.17, 0.36], color: RED },
  nes: { at: [-0.42, 0.63, 0.9], small: 0.9, wide: 1.3, deep: 1.05, flat: true, lamp: [-1.185, 0.262, 0.93], color: RED },
  psx: { at: [0, 0.285, 0.02], wide: 1.2, deep: 1, laid: true, lamp: [-0.98, 0.505, 0.66], color: GREEN },
  saturn: { at: [0, 0.415, -0.02], wide: 1.2, deep: 1, laid: true, lamp: [0.7, 0.63, 0.86], color: GREEN },
  dreamcast: { at: [0, 0.455, -0.16], wide: 1.2, deep: 1, laid: true, lamp: [0, 0.65, 0.5], color: AMBER },
  gc: { at: [0, 0.835, -0.08], wide: 0.82, deep: 1, laid: true, small: 0.8, lamp: [0, 1.065, 0.66], color: AMBER },
  segacd: { at: [1.05, 0.435, -0.17], wide: 0.94, deep: 1, laid: true, lamp: [0.6, 0.33, 0.99], color: RED },
  ps2: { at: [0.375, 0.545, 0.2], wide: 1.18, deep: 1, laid: true, slide: 1.24, lamp: [1.32, 0.661, 0.92], color: GREEN },
  "3do": { at: [-0.02, 0.53, 0.38], wide: 1.18, deep: 1, laid: true, slide: 1.24, lamp: [0.72, 0.325, 1.06], color: AMBER },
  // Diese vier sind durchgerechnet, siehe tools/regal/geraete; die Scheibe liegt in ihrer Lade.
  pc: { at: [0, 2.09, 0.43], wide: 1.18, deep: 1, laid: true, slide: 1.2, small: 0.95, lamp: [0, 1.745, 1.12], color: BLUE },
  dvd: { at: [0, 0.59, 0.48], wide: 1.18, deep: 1, laid: true, slide: 1.22, lamp: [-1.52, 0.55, 1.16], color: RED },
  bluray: { at: [-0.62, 0.365, 0.38], wide: 1.18, deep: 1, laid: true, slide: 1.22, lift: 0.09, lamp: [1.69, 0.375, 1.06], color: BLUE },
  uhd: { at: [0, 0.59, 0.53], wide: 1.18, deep: 1, laid: true, slide: 1.22, lamp: [-1.42, 0.6, 1.24], color: AMBER },
  wii: {
    at: wii(0.082, 0.8, 0.98),
    small: 0.9,
    wide: 1.08,
    deep: 1.05,
    pose: WII.clone().multiply(new T.Quaternion().setFromAxisAngle(Y, Math.PI / 2)),
    way: new T.Vector3(0, 0, 1).applyQuaternion(WII),
    lamp: wii(-0.185, 1.385, 1.03),
    color: GREEN,
  },
  wiiu: { at: [1.13, 0.355, 0.45], wide: 0.82, deep: 1.05, flat: true, lamp: [0.7, 0.2, 0.45], color: BLUE },
  ps3: { at: [1.02, 0.468, 1.31], wide: 0.98, deep: 1.05, flat: true, lamp: [1.48, 0.345, 1.29], color: BLUE },
  psp: { at: spot(0.74, 0, 0.36, -0.03), wide: 0.62, deep: 1.05, lean: LEAN, lamp: spot(0.74, 0.8, 0.02, 0.1), color: GREEN },
  switch: { at: spot(1.02, 0.55, 0.5, 0), wide: 0.3, deep: 1.05, lean: LEAN },
  switch2: { at: spot(1.16, 0.6, 0.57, 0), wide: 0.3, deep: 1.05, lean: LEAN },
  nds: { ...BEHIND, lamp: [0.6, 0.13, -0.22], color: GREEN },
  n3ds: { ...BEHIND, lamp: [0.6, 0.13, 0.31], color: BLUE },
};

export interface Device {
  group: T.Group;
  ready: Promise<Three>;
  lit: (k: number) => void;
  open?: (k: number) => void;
  dispose: () => void;
}
export interface Dock {
  /** `t`: Sekunden seit dem Start. */ step: (t: number) => void;
  /** Bis alles steht, in Sekunden. */
  long: number;
  dispose: () => void;
}

/** `middle`: wo die Konsole steht, `room`: wie breit es dort ist; `mediaOf` wird aus seiner jetzigen Lage geholt. */
export function createDock(root: T.Group, player: string, device: Device, mediaOf: () => Media | undefined, tall: number, middle: number, room: number, spark: T.Texture, shadow: T.Texture): Dock {
  const slot = SLOTS[player];
  const { group } = device;
  let size: Three | undefined;
  void device.ready.then(
    (s) => void (size = s),
    () => undefined,
  );
  group.visible = false;
  const lamp = new T.Sprite(new T.SpriteMaterial({ map: spark, color: slot.color ?? "#fff", transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, opacity: 0, toneMapped: false }));
  lamp.renderOrder = 12;
  if (slot.lamp) lamp.position.set(...slot.lamp);
  lamp.scale.setScalar(0.34);
  group.add(lamp);
  // Ein weicher Schatten auf dem, was hinter dem Gerät liegt
  const shade = new T.Sprite(new T.SpriteMaterial({ map: shadow, transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
  shade.renderOrder = 8.5;
  root.add(shade);
  root.add(group);

  const [way, over, into] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const turned = new T.Quaternion();
  const tip = new T.Quaternion();
  // Mit Klappe oder Schublade dauert es etwas länger: Sie muss danach wieder zu.
  const hatch = DOCK_MS[player] > 2000;
  const slide = slot.slide ?? 0;
  /** Unter einen Deckel kommt die Scheibe von vorn, sonst streift sie ihn. */
  const front = hatch && !slide && slot.laid ? 0.62 : 0;
  /** Was vorn herauskommt oder hineingeht, braucht Platz über dem Bildrand. */
  const reach = slide ? slide * 0.85 : slot.flat && player !== "dos" ? 0.5 : 0;
  const along = new T.Vector3();
  return {
    long: DOCK_MS[player] / 1000 + 0.45,
    step(t) {
      const m = mediaOf();
      shade.visible = false;
      if (m) {
        m.object.scale.setScalar(m.scale);
        m.object.visible = true;
      }
      group.visible = t > 0 && !!size && !!m;
      if (!group.visible || !size || !m) return;
      const media = m.object;
      const shrink = slot.wide / m.wide;
      const [w, h, d] = size;
      // Auch tiefe Konsolen bleiben ganz im Bild, mit Platz für das Modul darüber.
      const k = Math.min(Math.min(2, room * 0.97) / (w * 0.9 + d * 0.55), 1.45 / w, 1.2 / h) * (slot.small ?? 1);
      const tilt = slide ? 0.34 : slot.flat || slot.pose ? 0.3 : slot.laid ? 0.5 : 0.42;
      const come = smoother(0, 0.75, t);
      group.scale.setScalar(k);
      // Was von vorn hineinkommt, soll auch von vorn zu sehen sein.
      group.rotation.set(tilt, -0.5 + (slide || slot.flat ? 0.66 : slot.pose ? 0.5 : 0.22) * come, 0);
      group.position.set(middle, Math.max(-tall / 2, -0.78) + 0.03 + Math.sin(tilt) * (d / 2 + reach) * k + (slot.lift ?? 0) - 2.6 * (1 - come), 0.85 + (d * k) / 2);
      group.updateMatrix();
      shade.visible = true;
      shade.position.set(middle, group.position.y + (h * k) / 2 - 0.12, 0.8);
      shade.scale.set((w + d * 0.4) * k * 1.5, (h + d * 0.5) * k * 1.7, 1);
      shade.material.opacity = 0.85 * come;
      device.lit(0.55 + 0.45 * come);
      // Erst über die Öffnung, dann hinein.
      const high = m.high * shrink;
      // Ein Deckel ist schon offen, wenn die Scheibe kommt.
      const out = hatch ? (!front ? smoother(0.4, 0.85, t) : smoother(0.1, 0.55, t)) - smoother(1.5, 1.95, t) : 0;
      device.open?.(out);
      way.set(0, Math.cos(slot.lean ?? 0), -Math.sin(slot.lean ?? 0));
      if (slot.flat) way.set(0, 0, 1);
      if (slot.way) way.copy(slot.way);
      // Der Weg führt von Anfang an dorthin, wo die Lade offen stehen wird.
      along.set(0, 0, slide).add(over.set(...slot.at));
      over
        .copy(along)
        .setZ(along.z + front)
        .addScaledVector(way, front ? 0.8 : slot.laid ? 0.5 : high * 0.5 + (slot.lean ? 0.12 : 0.28))
        .applyMatrix4(group.matrix);
      into
        .copy(along.setZ(slot.at[2] + slide * out))
        .addScaledVector(way, slot.laid ? 0 : high * (0.5 - slot.deep))
        .applyMatrix4(group.matrix);
      if (slot.pose) tip.copy(slot.pose);
      else tip.setFromAxisAngle(X, slot.flat || slot.laid ? -Math.PI / 2 : -(slot.lean ?? 0));
      // Die Kontakte gehen voran.
      if (slot.flat) tip.multiply(HALF);
      turned.copy(group.quaternion).multiply(tip);
      const fly = smoother(front ? 0.36 : 0.1, front ? 1 : 0.95, t);
      const push = smoother(1.02, 1.36, t);
      const { z } = media.position;
      media.position.lerp(over, fly);
      // Erst nach vorn, dann hinüber: So streift nichts die Front des Geräts.
      const ahead = smoother(0.05, slot.laid ? 0.6 : 0.95, t);
      media.position.z = z + (over.z - z) * ahead + (front ? 1.3 : slide ? 0.5 : 0.35) * Math.sin(Math.PI * ahead);
      if (front) {
        // Erst flach nach hinten über die Mulde, dann hinunter.
        over.copy(along).addScaledVector(way, 0.36).applyMatrix4(group.matrix);
        media.position.lerp(over, smoother(0.95, 1.22, t));
      }
      media.position.lerp(into, push);
      // Vor dem Deckel liegt sie schon flach, bevor sie über dem Gerät ankommt.
      const lay = front ? smoother(0.12, 0.72, t) : fly;
      media.quaternion.slerp(turned, lay);
      media.scale.setScalar(m.scale + (shrink * k - m.scale) * lay);
      // Was ganz verschwindet, soll nirgends durchscheinen.
      if (slot.deep >= 1 && push === 1 && !out) media.visible = false;
      // Beim Einrasten gibt die Konsole ein wenig nach.
      group.position.y -= 0.03 * Math.sin(Math.PI * smoother(1.24, 1.5, t));
      lamp.material.opacity = slot.lamp ? smoother(0, 0.1, t - (hatch ? 1.95 : 1.42)) : 0;
    },
    dispose() {
      group.removeFromParent();
      lamp.material.dispose();
      shade.removeFromParent();
      shade.material.dispose();
      device.dispose();
    },
  };
}
