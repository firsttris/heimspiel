// Die Staffeln einer Serie: ein einzelnes Fach aus der Nähe, die Cover nach vorn wie die Empfehlungen in einer Videothek.
import * as T from "three";

import type { Ctx } from "./print";
import { WALL, clamp } from "./shape";

/** Höhe des Ausschnitts; das Fach ist 2,74 hoch. */
export const STAGE_VIEW = 3.15;
export const STAGE_MIDDLE = 1.17;
/** Platz rechts für die Folgen, als Anteil der Bildhöhe. */
const CARD = 0.68;
/** Abstand, bei dem sich zwei Cover gerade nicht berühren. */
const APART = 1.46;

export interface Box { group: T.Group; tall: number; lit: (k: number) => void; dispose: () => void }
interface Seat { box: Box; shade: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>; x: number; vx: number; z: number; vz: number; turn: number; vturn: number; tilt: number; vtilt: number; glow: number; vglow: number; wait: number }
export interface Stage { step: (selected: number, dt: number) => boolean; dispose: () => void; boxes: Box[] }

type Spring = <K extends string, V extends string>(o: Record<K | V, number>, at: K, speed: V, to: number, time: number, dt: number) => void;

/** Das Szenenbild als großes Plakat an der Rückwand, von der Leuchtleiste angestrahlt. */
export function poster(g: Ctx, picture: HTMLImageElement) {
  const { width: w, height: h } = g.canvas;
  const s = Math.max(w / picture.width, h / picture.height);
  g.imageSmoothingQuality = "high";
  g.drawImage(picture, (w - picture.width * s) / 2, (h - picture.height * s) * 0.12, picture.width * s, picture.height * s);
  const down = g.createLinearGradient(0, 0, 0, h);
  for (const [at, color] of [[0, "#ffdcae38"], [0.12, "#ffdcae14"], [0.35, "#0003"], [1, "#000b"]] as const) down.addColorStop(at, color);
  g.fillStyle = down;
  g.fillRect(0, 0, w, h);
  const across = g.createLinearGradient(0, 0, w, 0);
  for (const [at, color] of [[0, "#000a"], [0.12, "#0000"], [0.88, "#0000"], [1, "#000a"]] as const) across.addColorStop(at, color);
  g.fillStyle = across;
  g.fillRect(0, 0, w, h);
}

export function createStage(root: T.Group, boxes: Box[], width: number, plane: T.PlaneGeometry, shadow: T.Texture, spring: Spring): Stage {
  const first = -width / 2 + 0.95;
  const last = Math.max(first, width / 2 - CARD * STAGE_VIEW - 0.75);
  const gap = boxes.length > 1 ? Math.min(APART, (last - first) / (boxes.length - 1)) : 0;
  const from = (first + last - gap * (boxes.length - 1)) / 2;
  const crowded = gap < APART - 0.01;
  const seats = boxes.map((box, i): Seat => {
    const shade = new T.Mesh(plane, new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, opacity: 0.85 }));
    shade.rotation.x = -Math.PI / 2;
    shade.renderOrder = 5;
    root.add(box.group, shade);
    // Alle kommen aus der Mitte und fächern sich auf.
    return { box, shade, x: (first + last) / 2, vx: 0, z: WALL + 0.5, vz: 0, turn: 0, vturn: 0, tilt: 0, vtilt: 0, glow: 0.2, vglow: 0, wait: i * 0.025 };
  });
  let time = 0;
  return {
    boxes,
    step(selected, dt) {
      time += dt;
      let busy = false;
      seats.forEach((s, i) => {
        if ((s.wait -= dt) > 0) return void (busy = true);
        const d = i - selected;
        const side = Math.sign(d);
        // Neben der gewählten rücken die anderen zur Seite, damit sie frei steht.
        const push = crowded ? side * (APART - gap) * 0.62 * Math.max(0, 1 - (Math.abs(d) - 1) * 0.3) : 0;
        const goal = {
          x: clamp(from + i * gap + push, first - 0.12, last + 0.12),
          z: d ? -0.42 - 0.1 * Math.min(Math.abs(d), 8) : 0.62,
          turn: d ? side * (crowded ? -0.3 : -0.1) : 0.07,
          tilt: d ? -0.1 : -0.02,
          glow: d ? 0.5 : 1,
        };
        for (const k of ["x", "z", "turn", "tilt", "glow"] as const) {
          spring(s, k, `v${k}`, goal[k], 0.3, dt);
          if (Math.abs(s[k] - goal[k]) > 0.0008 || Math.abs(s[`v${k}`]) > 0.002) busy = true;
        }
        const { group, tall, lit } = s.box;
        group.position.set(s.x, (tall / 2) * Math.cos(s.tilt) + 0.004, s.z);
        group.rotation.set(s.tilt, s.turn - Math.PI / 2, 0, "XYZ");
        lit(s.glow);
        s.shade.position.set(s.x, 0.004, s.z + 0.12);
        s.shade.scale.set(1.75, 0.85, 1);
      });
      return busy || time < 0.5;
    },
    dispose() {
      for (const s of seats) {
        s.box.dispose();
        s.shade.material.dispose();
      }
    },
  };
}
