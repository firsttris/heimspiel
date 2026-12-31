// Beim Start kommt die Konsole dazu, das Modul steckt sich hinein, und ihre Lampe geht an.
import * as T from "three";

import { smoother } from "./shape";
import type { Media } from "./unfold";

type Three = [number, number, number];
/** Alles in Maßen des Konsolenmodells: Boden bei 0, vorn ist +z. */
interface Slot {
  /** Mitte der Öffnung. */
  at: Three;
  /** So breit ist das Modul darin, und so tief verschwindet es (Anteil seiner Höhe). */
  wide: number;
  deep: number;
  /** Nach hinten geneigt, wie Handhelds in ihrem Halter stehen. */
  lean?: number;
  /** Kommt flach von vorn statt aufrecht von oben. */
  flat?: boolean;
  /** Kleiner als sonst, damit alles im Bild bleibt. */
  small?: number;
  lamp?: Three;
  color?: string;
}
const LEAN = (12 * Math.PI) / 180;
/** Ein Punkt auf einem geneigten Handheld: rechts, hoch ab der Mitte, nach vorn; wie `spot` in tools/regal/formen.py. */
const spot = (high: number, u: number, v: number, w: number): Three => [u, 0.03 + (v + high / 2) * Math.cos(LEAN) + w * Math.sin(LEAN), w * Math.cos(LEAN) - (v + high / 2) * Math.sin(LEAN)];
const RED = "#ff3a22";
const SLOTS: Record<string, Slot> = {
  n64: { at: [0, 0.66, -0.385], wide: 1.16, deep: 0.3, lamp: [0, 0.165, 0.78], color: RED },
  snes: { at: [0, 0.665, -0.3], wide: 1.16, deep: 0.3, lamp: [0.53, 0.63, 0.92], color: RED },
  genesis: { at: [0.42, 0.52, -0.52], wide: 0.86, deep: 0.3, lamp: [0.42, 0.57, 0.365], color: RED },
  mastersystem: { at: [0.48, 0.54, -0.46], wide: 0.74, deep: 0.3 },
  sega32x: { at: [0, 0.92, -0.46], wide: 0.82, deep: 0.3, small: 0.95, lamp: [0, 0.485, 0.66], color: RED },
  gb: { at: spot(1.48, 0, 0.74, -0.08), wide: 0.62, deep: 0.8, small: 0.88, lean: LEAN, lamp: spot(1.48, -0.315, 0.37, 0.155), color: RED },
  gbc: { at: spot(1.335, 0, 0.667, -0.07), wide: 0.58, deep: 0.8, small: 0.88, lean: LEAN, lamp: spot(1.335, -0.282, 0.37, 0.13), color: RED },
  gba: { at: spot(0.82, 0, 0.395, -0.05), wide: 0.62, deep: 0.62, lean: LEAN, lamp: spot(0.82, 0.6, 0.215, 0.135), color: "#5dff4a" },
  gamegear: { at: spot(1.12, 0, 0.555, -0.09), wide: 0.66, deep: 0.7, lean: LEAN, lamp: spot(1.12, -0.44, 0.4, 0.18), color: RED },
  dos: { at: [0.65, 0.335, 0.352], wide: 0.5, deep: 0.86, flat: true, lamp: [0.42, 0.17, 0.36], color: RED },
};

export interface Device { group: T.Group; ready: Promise<Three>; lit: (k: number) => void; dispose: () => void }
export interface Dock { /** `t`: Sekunden seit dem Start. */ step: (t: number) => void; dispose: () => void }

/** `middle`: wo die Konsole steht, `room`: wie breit es dort ist; `mediaOf` wird aus seiner jetzigen Lage geholt. */
export function createDock(root: T.Group, player: string, device: Device, mediaOf: () => Media | undefined, tall: number, middle: number, room: number, spark: T.Texture): Dock {
  const slot = SLOTS[player];
  const { group } = device;
  let size: Three | undefined;
  void device.ready.then((s) => void (size = s), () => undefined);
  group.visible = false;
  const lamp = new T.Sprite(new T.SpriteMaterial({ map: spark, color: slot.color ?? "#fff", transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, opacity: 0, toneMapped: false }));
  lamp.renderOrder = 12;
  if (slot.lamp) lamp.position.set(...slot.lamp);
  lamp.scale.setScalar(0.34);
  group.add(lamp);
  root.add(group);

  const [way, over, into] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const turned = new T.Quaternion();
  const tip = new T.Quaternion();
  const X = new T.Vector3(1, 0, 0);
  return {
    step(t) {
      const m = mediaOf();
      if (m) m.object.scale.setScalar(m.scale);
      group.visible = t > 0 && !!size && !!m;
      if (!group.visible || !size || !m) return;
      const media = m.object;
      const shrink = slot.wide / m.wide;
      const [w, h, d] = size;
      // Auch tiefe Konsolen bleiben ganz im Bild, mit Platz für das Modul darüber.
      const k = Math.min(Math.min(2, room * 0.97) / (w * 0.9 + d * 0.55), 1.45 / w, 1.2 / h) * (slot.small ?? 1);
      const tilt = slot.flat ? 0.3 : 0.42;
      const come = smoother(0, 0.75, t);
      group.scale.setScalar(k);
      group.rotation.set(tilt, -0.5 + 0.22 * come, 0);
      group.position.set(middle, Math.max(-tall / 2, -0.78) + 0.03 + (Math.sin(tilt) * d * k) / 2 - 2.6 * (1 - come), 0.85 + (d * k) / 2);
      group.updateMatrix();
      device.lit(0.55 + 0.45 * come);
      // Erst über die Öffnung, dann hinein.
      const high = m.high * shrink;
      way.set(0, Math.cos(slot.lean ?? 0), -Math.sin(slot.lean ?? 0));
      if (slot.flat) way.set(0, 0, 1);
      over.set(...slot.at).addScaledVector(way, high * 0.5 + (slot.lean ? 0.12 : 0.28)).applyMatrix4(group.matrix);
      into.set(...slot.at).addScaledVector(way, high * (0.5 - slot.deep)).applyMatrix4(group.matrix);
      tip.setFromAxisAngle(X, slot.flat ? -Math.PI / 2 : -(slot.lean ?? 0));
      turned.copy(group.quaternion).multiply(tip);
      const fly = smoother(0.1, 0.95, t);
      const push = smoother(1.02, 1.36, t);
      media.position.lerp(over, fly).lerp(into, push);
      media.position.z += 0.35 * Math.sin(Math.PI * fly);
      media.quaternion.slerp(turned, fly);
      media.scale.setScalar(m.scale + (shrink * k - m.scale) * fly);
      // Beim Einrasten gibt die Konsole ein wenig nach.
      group.position.y -= 0.03 * Math.sin(Math.PI * smoother(1.24, 1.5, t));
      lamp.material.opacity = slot.lamp ? smoother(1.42, 1.52, t) : 0;
    },
    dispose() {
      group.removeFromParent();
      lamp.material.dispose();
      device.dispose();
    },
  };
}
