// Die Staffeln einer Serie oder was man zuletzt offen hatte: ein einzelnes Fach aus der Nähe, die Cover nach vorn wie die Empfehlungen in einer Videothek.
import * as T from "three";

import type { Ctx, Picture } from "./print";
import type { Page } from "./types";
import type { Unfolded } from "./unfold";
import { WALL, clamp, smooth } from "./shape";

/** Höhe des Ausschnitts; das Fach ist 2,74 hoch. */
export const STAGE_VIEW = 3.15;
export const STAGE_MIDDLE = 1.17;
/** Luft zwischen zwei Covern. */
const AIR = 0.14;

export interface Box { group: T.Group; tall: number; depth: number; /** Breite des Rückens. */ wide: number; unfold: () => Unfolded; lit: (k: number) => void; dispose: () => void }
interface Seat { box: Box; shade: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>; x: number; vx: number; z: number; vz: number; turn: number; vturn: number; tilt: number; vtilt: number; lift: number; vlift: number; glow: number; vglow: number }
/** Aufgeklappt kommt die Hülle so nah, dass das Heft vom Sofa aus zu lesen ist. */
export const NEAR = 1.45;
const LEAN = -0.07;
/** So schnell dreht sich die Scheibe höchstens. */
const SPEED = 9;
interface Opened { i: number; x: number; model: Unfolded; p: number; vp: number; wanted: boolean; wait: number; z: number; turning: number; playing: boolean }
export interface Stage { step: (selected: number, dt: number) => boolean; /** `wait`: erst nach so vielen Sekunden. */ unfold: (i: number, x: number, z: number, page?: Page, wait?: number) => void; /** Wo das gewählte Cover zur Ruhe kommt. */ rest: (selected: number) => { x: number; z: number }; /** 0 zu, 1 offen. */ open: () => number; refresh: () => void; /** Die Hüllen kommen angeflogen, statt schon dazustehen. */ arrive: () => void; /** 1: Alle sind in der Luft und werfen keinen Schatten auf das Brett. */ aloft: (k: number) => void; dispose: () => void; boxes: Box[] }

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

/** So weit drehen sich die Hüllen neben der gewählten zur Mitte, wenn es viele sind. */
const TURNED = 1.05;
/** So weit vorn stehen die gewählte und die gedrehten daneben. */
const FRONT_Z = 0.62;
const BESIDE = -0.12;
/** So viel Platz braucht eine gedrehte Hülle neben der nächsten mindestens und höchstens. */
const [PACKED, LOOSE] = [0.25, 0.5];
/** Gedrehte Hüllen stehen gerade, sonst stießen sie oben aneinander. */
const tiltOf = (crowded: boolean) => (crowded ? 0 : -0.1);
/** So weit rutscht eine Hülle am Rand höchstens nach hinten. */
const AWAY = 1.05;
/** `back`: 0 in der Reihe, 1 ganz dahinter und nicht mehr zu sehen. */
interface Pose { x: number; z: number; turn: number; back: number }

/** Wo die Hüllen stehen, wenn die Auswahl gerade bei `at` ist, auch zwischen zweien. Weil alles nur davon abhängt, berühren sie sich nie. */
export function flow(boxes: { depth: number; wide: number }[], width: number): (at: number) => Pose[] {
  const n = boxes.length;
  const room = width - 1.9;
  // So weit ist es von der gewählten zur nächsten.
  const gap = boxes.slice(1).map((b, i) => {
    const a = boxes[i];
    const beside = (p: typeof a, q: typeof a) => p.depth / 2 + (q.depth / 2) * Math.cos(TURNED) + (q.wide / 2) * Math.sin(TURNED);
    return Math.max(beside(a, b), beside(b, a), ((a.depth + b.depth) / 2) * Math.cos(TURNED / 2) + ((a.wide + b.wide) / 2) * Math.sin(TURNED / 2)) + 0.07;
  });
  const widest = Math.max(0, ...gap);
  const step = clamp((room - 2 * widest) / Math.max(1, n - 3), PACKED, LOOSE);
  // Breite Schuber brauchen auch gedreht mehr Platz.
  const packed = gap.map((_, i) => Math.max(step, ((boxes[i].wide + boxes[i + 1].wide) / 2 + 0.03) / Math.sin(TURNED)));
  const placesAt = (at: number) => {
    const places = [0];
    for (let i = 1; i < n; i++) places.push(places[i - 1] + gap[i - 1] + (packed[i - 1] - gap[i - 1]) * clamp(Math.abs(at - (i - 0.5)) - 0.5, 0, 1));
    return places;
  };
  /** So weit außen darf eine Hülle höchstens stehen, damit sie die Seitenwand nicht berührt. */
  const edge = (i: number, k: number) => width / 2 - 0.07 - 0.2 * (1 - k) - (boxes[i].depth / 2) * Math.cos(TURNED * k) - (boxes[i].wide / 2) * Math.sin(TURNED * k);
  return (at) => {
    const places = placesAt(at);
    const away = (i: number) => Math.min(1, Math.abs(i - at));
    const low = clamp(Math.floor(at), 0, n - 1);
    const here = places[low] + ((places[low + 1] ?? places[low]) - places[low]) * (at - low);
    // Die Auswahl steht in der Mitte und die Reihe wandert darunter durch, bis ihr Ende an der Wand steht.
    const [from, to] = [edge(n - 1, away(n - 1)) - places[n - 1], -edge(0, away(0))];
    const shift = from < to ? clamp(-here, from, to) : (from + to) / 2;
    return boxes.map((_, i) => {
      const side = Math.sign(i - at);
      const k = away(i);
      const x = places[i] + shift;
      // Was nicht mehr hineinpasst, rutscht entlang seiner Nachbarn nach hinten und steht dann hinter ihnen.
      const back = smooth(0.4, 1, k) * clamp((Math.abs(x) - edge(i, 1)) / packed[side > 0 ? i - 1 : i], 0, 1);
      const reach = (boxes[i].depth / 2) * Math.sin(TURNED) + (boxes[i].wide / 2) * Math.cos(TURNED);
      const slip = Math.min(AWAY, (BESIDE - WALL - 0.04 - reach) / Math.sin(TURNED)) * smooth(0, 1, back);
      return { x: x - side * slip * Math.cos(TURNED), z: FRONT_Z + (BESIDE - FRONT_Z) * smooth(0, 1, k) - slip * Math.sin(TURNED), turn: 0.07 * (1 - k) - side * TURNED * k, back };
    });
  };
}

export function createStage(root: T.Group, boxes: Box[], width: number, plane: T.PlaneGeometry, shadow: T.Texture, spring: Spring, start = 0): Stage {
  const first = -width / 2 + 0.95;
  const last = -first;
  const places = [0];
  for (let i = 1; i < boxes.length; i++) places.push(places[i - 1] + (boxes[i - 1].depth + boxes[i].depth) / 2 + AIR);
  const long = places[places.length - 1];
  /** Mehr, als nebeneinander Platz hat. */
  const crowded = long > last - first;
  const flowing = flow(boxes, width);
  /** Breite Schachteln bleiben ganz im Bild; vorn wirkt das Fach schmaler. */
  const edgeOf = (box: Box, chosen: boolean) => Math.min(last + 0.12, width / 2 - box.depth / 2 - (chosen ? 0.32 : 0.1));
  const posesAt = (at: number): Pose[] =>
    crowded
      ? flowing(at)
      : boxes.map((box, i) => {
          const d = i - Math.round(at);
          const edge = edgeOf(box, !d);
          return { back: 0, x: clamp(places[i] - long / 2, -edge, edge), z: d ? -0.42 - 0.1 * Math.min(Math.abs(d), 8) : FRONT_Z, turn: d ? Math.sign(d) * -0.1 : 0.07 };
        });
  /** Die Auswahl, weich nachgeführt. */
  const finger = { at: start, v: 0 };
  /** So lange bewegen sich die Hüllen noch einzeln, nach dem Zuklappen etwa. */
  let loose = 0;
  const begin = posesAt(start);
  const seats = boxes.map((box, i): Seat => {
    const shade = new T.Mesh(plane, new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, opacity: 0.85 }));
    shade.rotation.x = -Math.PI / 2;
    shade.renderOrder = 5;
    root.add(box.group, shade);
    const { x, z, turn } = begin[i];
    return { box, shade, x, vx: 0, z, vz: 0, turn, vturn: 0, tilt: i === start ? -0.02 : tiltOf(crowded), vtilt: 0, lift: 0, vlift: 0, glow: i === start ? 1 : 0.5, vglow: 0 };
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
    rest: (selected) => posesAt(selected)[selected],
    open: () => opened?.p ?? 0,
    refresh: () => opened?.model.refresh(),
    arrive: () => {
      loose = 1;
      seats.forEach((s, i) => Object.assign(s, { x: posesAt(finger.at)[i].x, z: FRONT_Z, glow: 1 }));
    },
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
      spring(finger, "at", "v", selected, 0.16, dt);
      if (Math.abs(finger.at - selected) > 0.0008 || Math.abs(finger.v) > 0.002) busy = true;
      loose = opened ? 1 : Math.max(0, loose - dt);
      const poses = posesAt(crowded ? finger.at : selected);
      seats.forEach((s, i) => {
        const d = i - selected;
        const { x, z, turn, back } = poses[i];
        const near = crowded ? Math.max(0, 1 - Math.abs(i - finger.at)) : d ? 0 : 1;
        const goal = { x, z, turn, tilt: tiltOf(crowded) * (1 - near) - 0.02 * near, lift: 0, glow: (0.5 + 0.5 * near) * (1 - 0.8 * back) };
        if (opened?.wanted) {
          if (opened.i === i) Object.assign(goal, { x: opened.x, z: opened.z, turn: 0, tilt: LEAN, lift: STAGE_MIDDLE - s.box.tall / 2 - 0.02, glow: 1 });
          else Object.assign(goal, { glow: 0.07, z: goal.z - 0.5 });
        }
        for (const k of ["x", "z", "turn", "tilt", "lift", "glow"] as const) {
          if (crowded && !loose) Object.assign(s, { [k]: goal[k], [`v${k}`]: 0 });
          else spring(s, k, `v${k}`, goal[k], 0.3, dt);
          if (Math.abs(s[k] - goal[k]) > 0.0008 || Math.abs(s[`v${k}`]) > 0.002) busy = true;
        }
        const { group, tall, lit } = s.box;
        group.visible = s.shade.visible = back < 1;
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
