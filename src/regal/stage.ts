// Die Staffeln einer Serie: ein einzelnes Fach aus der Nähe, die Cover nach vorn wie die Empfehlungen in einer Videothek.
import * as T from "three";

import type { Ctx } from "./print";
import type { Page } from "./types";
import type { Unfolded } from "./unfold";
import { WALL, clamp } from "./shape";

/** Höhe des Ausschnitts; das Fach ist 2,74 hoch. */
export const STAGE_VIEW = 3.15;
export const STAGE_MIDDLE = 1.17;
/** Abstand, bei dem sich zwei Cover gerade nicht berühren. */
const APART = 1.46;

export interface Box { group: T.Group; tall: number; depth: number; unfold: () => Unfolded; lit: (k: number) => void; dispose: () => void }
interface Seat { box: Box; shade: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>; x: number; vx: number; z: number; vz: number; turn: number; vturn: number; tilt: number; vtilt: number; lift: number; vlift: number; glow: number; vglow: number; wait: number }
/** Aufgeklappt kommt die Hülle so nah, dass das Heft vom Sofa aus zu lesen ist. */
export const NEAR = 1.45;
const LEAN = -0.07;
interface Opened { i: number; x: number; model: Unfolded; p: number; vp: number; wanted: boolean; turning: number; playing: boolean }
export interface Stage { step: (selected: number, dt: number) => boolean; unfold: (i: number, x: number, page?: Page) => void; /** 0 zu, 1 offen. */ open: () => number; refresh: () => void; dispose: () => void; boxes: Box[] }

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
  const last = -first;
  const gap = boxes.length > 1 ? Math.min(APART, (last - first) / (boxes.length - 1)) : 0;
  const from = (first + last - gap * (boxes.length - 1)) / 2;
  const crowded = gap < APART - 0.01;
  const seats = boxes.map((box, i): Seat => {
    const shade = new T.Mesh(plane, new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, opacity: 0.85 }));
    shade.rotation.x = -Math.PI / 2;
    shade.renderOrder = 5;
    root.add(box.group, shade);
    // Alle kommen aus der Mitte und fächern sich auf.
    return { box, shade, x: (first + last) / 2, vx: 0, z: WALL + 0.5, vz: 0, turn: 0, vturn: 0, tilt: 0, vtilt: 0, lift: 0, vlift: 0, glow: 0.2, vglow: 0, wait: i * 0.025 };
  });
  let time = 0;
  let opened: Opened | undefined;
  /** Zugeklappt steht wieder die Hülle aus einem Stück da. */
  const swap = (o: Opened, open: boolean) => {
    for (const c of boxes[o.i].group.children) c.visible = c === o.model.group ? open : !open;
  };
  const scrap = () => {
    if (!opened) return;
    swap(opened, false);
    opened.model.dispose();
    opened = undefined;
  };
  return {
    boxes,
    open: () => opened?.p ?? 0,
    refresh: () => opened?.model.refresh(),
    unfold(i, x, page) {
      if (!page) return void (opened && (opened.wanted = false));
      if (opened && opened.i !== i) scrap();
      if (!opened) {
        const model = boxes[i].unfold();
        model.group.rotation.y = Math.PI / 2;
        boxes[i].group.add(model.group);
        opened = { i, x, model, p: 0, vp: 0, wanted: true, turning: 0, playing: false };
        swap(opened, true);
        model.set(0);
      }
      opened.wanted = true;
      opened.x = x;
      opened.playing = !!page.playing;
      opened.model.write(page);
    },
    step(selected, dt) {
      time += dt;
      let busy = false;
      if (opened) {
        const o = opened;
        spring(o, "p", "vp", o.wanted ? 1 : 0, 0.3, dt);
        // Die Scheibe läuft an, wenn eine Folge startet.
        o.turning += ((o.playing ? 9 : 0) - o.turning) * Math.min(1, dt * 2);
        o.model.spin(o.turning * dt);
        o.model.set(clamp(o.p, 0, 1));
        if (Math.abs(o.p - (o.wanted ? 1 : 0)) > 0.0008 || Math.abs(o.vp) > 0.002 || o.turning > 0.01) busy = true;
        else if (!o.wanted) scrap();
      }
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
          lift: 0,
          glow: d ? 0.5 : 1,
        };
        if (opened?.wanted) {
          if (opened.i === i) Object.assign(goal, { x: opened.x, z: NEAR, turn: 0, tilt: LEAN, lift: STAGE_MIDDLE - s.box.tall / 2 - 0.02, glow: 1 });
          else Object.assign(goal, { glow: 0.07, z: goal.z - 0.5 });
        }
        for (const k of ["x", "z", "turn", "tilt", "lift", "glow"] as const) {
          spring(s, k, `v${k}`, goal[k], 0.3, dt);
          if (Math.abs(s[k] - goal[k]) > 0.0008 || Math.abs(s[`v${k}`]) > 0.002) busy = true;
        }
        const { group, tall, lit } = s.box;
        group.position.set(s.x, (tall / 2) * Math.cos(s.tilt) + 0.004 + s.lift, s.z);
        group.rotation.set(s.tilt, s.turn - Math.PI / 2, 0, "XYZ");
        lit(s.glow);
        s.shade.position.set(s.x, 0.004, s.z + 0.12);
        s.shade.scale.set(1.75, 0.85, 1);
        s.shade.material.opacity = 0.85 * (1 - Math.min(1, s.lift * 6));
      });
      return busy || time < 0.5;
    },
    dispose() {
      scrap();
      for (const s of seats) {
        s.box.dispose();
        s.shade.material.dispose();
      }
    },
  };
}
