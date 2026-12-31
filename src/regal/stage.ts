// Die Staffeln einer Serie oder was man zuletzt offen hatte: ein einzelnes Fach aus der Nähe, die Cover nach vorn wie die Empfehlungen in einer Videothek.
import * as T from "three";

import type { Ctx, Picture } from "./print";
import type { Page } from "./types";
import type { Unfolded } from "./unfold";
import { WALL, clamp } from "./shape";

/** Höhe des Ausschnitts; das Fach ist 2,74 hoch. */
export const STAGE_VIEW = 3.15;
export const STAGE_MIDDLE = 1.17;
/** Luft zwischen zwei Covern. */
const AIR = 0.14;

export interface Box { group: T.Group; tall: number; depth: number; unfold: () => Unfolded; lit: (k: number) => void; dispose: () => void }
interface Seat { box: Box; shade: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>; x: number; vx: number; z: number; vz: number; turn: number; vturn: number; tilt: number; vtilt: number; lift: number; vlift: number; glow: number; vglow: number; wait: number }
/** Aufgeklappt kommt die Hülle so nah, dass das Heft vom Sofa aus zu lesen ist. */
export const NEAR = 1.45;
const LEAN = -0.07;
/** So schnell dreht sich die Scheibe höchstens. */
const SPEED = 9;
interface Opened { i: number; x: number; model: Unfolded; p: number; vp: number; wanted: boolean; wait: number; z: number; turning: number; playing: boolean }
export interface Stage { step: (selected: number, dt: number) => boolean; /** `wait`: erst nach so vielen Sekunden. */ unfold: (i: number, x: number, z: number, page?: Page, wait?: number) => void; /** Wo das gewählte Cover zur Ruhe kommt. */ rest: (selected: number) => { x: number; z: number }; /** 0 zu, 1 offen. */ open: () => number; refresh: () => void; /** Die Hüllen kommen angeflogen, statt sich aus der Mitte aufzufächern. */ arrive: () => void; /** 1: Alle sind in der Luft und werfen keinen Schatten auf das Brett. */ aloft: (k: number) => void; dispose: () => void; boxes: Box[] }

type Spring = <K extends string, V extends string>(o: Record<K | V, number>, at: K, speed: V, to: number, time: number, dt: number) => void;

/** Das Szenenbild als großes Plakat an der Rückwand, von der Leuchtleiste angestrahlt. */
export function poster(g: Ctx, picture: Picture) {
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

/** `least`: So eng dürfen sie höchstens zusammenrücken; was dann nicht hineinpasst, steht am Rand hintereinander. */
export function createStage(root: T.Group, boxes: Box[], width: number, plane: T.PlaneGeometry, shadow: T.Texture, spring: Spring, least = 0): Stage {
  const first = -width / 2 + 0.95;
  const last = -first;
  const places = [0];
  for (let i = 1; i < boxes.length; i++) places.push(places[i - 1] + (boxes[i - 1].depth + boxes[i].depth) / 2 + AIR);
  const long = places[places.length - 1];
  const tight = long ? clamp((last - first) / long, least, 1) : 1;
  const crowded = tight < 0.99;
  const spill = Math.max(0, (long * tight - (last - first)) / 2);
  const along = (i: number) => (places[i] - long / 2) * tight;
  const restOf = (i: number, selected: number) => along(i) - clamp(along(selected), -spill, spill);
  const FRONT_Z = 0.62;
  /** Breite Schachteln bleiben ganz im Bild; vorn wirkt das Fach schmaler. */
  const edgeOf = (box: Box, chosen: boolean) => Math.min(last + 0.12, width / 2 - box.depth / 2 - (chosen ? 0.32 : 0.1));
  const seats = boxes.map((box, i): Seat => {
    const shade = new T.Mesh(plane, new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, opacity: 0.85 }));
    shade.rotation.x = -Math.PI / 2;
    shade.renderOrder = 5;
    root.add(box.group, shade);
    // Alle kommen aus der Mitte und fächern sich auf.
    return { box, shade, x: (first + last) / 2, vx: 0, z: WALL + 0.5, vz: 0, turn: 0, vturn: 0, tilt: 0, vtilt: 0, lift: 0, vlift: 0, glow: 0.2, vglow: 0, wait: i * 0.025 };
  });
  let time = 0;
  let air = 0;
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
    rest: (selected) => {
      const edge = edgeOf(boxes[selected], true);
      return { x: clamp(restOf(selected, selected), -edge, edge), z: FRONT_Z };
    },
    open: () => opened?.p ?? 0,
    refresh: () => opened?.model.refresh(),
    arrive: () => seats.forEach((s, i) => Object.assign(s, { wait: 0, x: along(i), z: FRONT_Z, glow: 1 })),
    aloft: (k) => void (air = k),
    unfold(i, x, z, page, wait = 0) {
      if (!page) return void (opened && (opened.wanted = false));
      if (opened && opened.i !== i) scrap();
      if (!opened) {
        const model = boxes[i].unfold();
        model.group.rotation.y = Math.PI / 2;
        boxes[i].group.add(model.group);
        opened = { i, x, model, p: 0, vp: 0, wanted: true, wait, z, turning: 0, playing: false };
        swap(opened, true);
        model.set(0);
      }
      opened.wanted = true;
      Object.assign(opened, { x, z });
      opened.playing = !!page.playing;
      opened.model.write(page);
    },
    step(selected, dt) {
      time += dt;
      let busy = false;
      if (opened) {
        const o = opened;
        o.wait -= dt;
        spring(o, "p", "vp", o.wanted && o.wait <= 0 ? 1 : 0, o.wanted ? 0.3 : 0.15, dt);
        // Die Scheibe läuft an, wenn eine Folge startet.
        o.turning += ((o.playing ? SPEED : 0) - o.turning) * Math.min(1, dt * 2);
        o.model.spin(o.turning * dt, o.turning / SPEED);
        o.model.set(clamp(o.p, 0, 1));
        if (Math.abs(o.p - (o.wanted ? 1 : 0)) > 0.0008 || Math.abs(o.vp) > 0.002 || o.turning > 0.01) busy = true;
        else if (!o.wanted) scrap();
      }
      seats.forEach((s, i) => {
        if ((s.wait -= dt) > 0) return void (busy = true);
        const d = i - selected;
        const side = Math.sign(d);
        // Neben der gewählten rücken die anderen zur Seite, damit sie frei steht.
        const push = crowded ? side * (s.box.depth + AIR) * (1 - tight) * 0.62 * Math.max(0, 1 - (Math.abs(d) - 1) * 0.3) : 0;
        const free = restOf(i, selected) + push;
        const edge = edgeOf(s.box, !d);
        const goal = {
          x: clamp(free, -edge, edge),
          z: d ? -0.42 - 0.1 * Math.min(Math.abs(d), 8) : FRONT_Z,
          turn: d ? side * (crowded ? -0.3 : -0.1) : 0.07,
          tilt: d ? -0.1 : -0.02,
          lift: 0,
          glow: d ? 0.5 : 1,
        };
        if (opened?.wanted) {
          if (opened.i === i) Object.assign(goal, { x: opened.x, z: opened.z, turn: 0, tilt: LEAN, lift: STAGE_MIDDLE - s.box.tall / 2 - 0.02, glow: 1 });
          else Object.assign(goal, { glow: 0.07, z: goal.z - 0.5 });
        }
        for (const k of ["x", "z", "turn", "tilt", "lift", "glow"] as const) {
          spring(s, k, `v${k}`, goal[k], 0.3, dt);
          if (Math.abs(s[k] - goal[k]) > 0.0008 || Math.abs(s[`v${k}`]) > 0.002) busy = true;
        }
        const { group, tall, lit } = s.box;
        group.visible = s.shade.visible = Math.abs(free) < last + 1.6;
        group.position.set(s.x, (tall / 2) * Math.cos(s.tilt) + 0.004 + s.lift, s.z);
        group.rotation.set(s.tilt, s.turn - Math.PI / 2, 0, "XYZ");
        lit(s.glow);
        s.shade.position.set(s.x, 0.004, s.z + 0.12);
        s.shade.scale.set(1.75, 0.85, 1);
        s.shade.material.opacity = 0.85 * (1 - Math.min(1, s.lift * 6)) * (1 - air);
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
