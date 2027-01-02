// Die Staffeln einer Serie: ein einzelnes Fach aus der Nähe, die Cover nach vorn wie die Empfehlungen in einer Videothek.
import * as T from "three";

import type { Ctx, Picture } from "./print";
import type { Page } from "./types";
import type { Unfolded } from "./unfold";
import { CLEAR, PEEK, clamp, emerge, smooth, swing } from "./shape";

/** Höhe des Ausschnitts; das Fach ist 2,74 hoch. */
export const STAGE_VIEW = 3.15;
export const STAGE_MIDDLE = 1.17;
/** Luft zwischen zwei Covern. */
const AIR = 0.14;

export interface Box {
  group: T.Group;
  tall: number;
  depth: number;
  /** Breite des Rückens. */
  wide: number;
  /** Aufgeklappt mit allem, was daneben liegt. */
  across: number;
  /** Eine Pappschachtel. */
  card?: boolean;
  unfold: () => Unfolded;
  lit: (k: number) => void;
  dispose: () => void;
}
interface Seat {
  box: Box;
  /** Wie weit sie aus der Reihe heraus ist. */
  p: number;
  vp: number;
  q: number;
  vq: number;
  shade: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
  x: number;
  vx: number;
  z: number;
  vz: number;
  turn: number;
  vturn: number;
  tilt: number;
  vtilt: number;
  lift: number;
  vlift: number;
  glow: number;
  vglow: number;
}
/** Aufgeklappt kommt die Hülle so nah, dass das Heft vom Sofa aus zu lesen ist. */
export const NEAR = 1.45;
const LEAN = -0.07;
/** So schnell dreht sich die Scheibe höchstens. */
const SPEED = 9;
/** Danach bewegt sich beim Einlegen nichts mehr. */
interface Opened {
  i: number;
  x: number;
  model: Unfolded;
  p: number;
  vp: number;
  wanted: boolean;
  wait: number;
  z: number;
  turning: number;
  playing: boolean;
  /** Seit wann es startet; danach läuft es zurück. */
  docking: number;
}
export interface Stage {
  step: (selected: number, dt: number) => boolean;
  /** `wait`: erst nach so vielen Sekunden. */
  unfold: (i: number, x: number, z: number, page?: Page, wait?: number) => void;
  /** 0 zu, 1 offen. */
  open: () => number;
  refresh: () => void;
  /** Die Hüllen kommen angeflogen, statt schon dazustehen. */
  arrive: (tucked: boolean) => void;
  /** Hält auch die gewählte in der Reihe, solange alle aus dem Schuber kommen oder hineingehen; `true`, sobald sie dort steht. */
  tuck: (on: boolean) => boolean;
  /** Die Plätze in der Reihe, ohne die herausgezogene. */
  places: () => { spines: boolean; at: { x: number; z: number }[] };
  /** 1: Alle sind in der Luft und werfen keinen Schatten auf das Brett. */
  aloft: (k: number) => void;
  dispose: () => void;
  boxes: Box[];
}

type Spring = <K extends string, V extends string>(o: Record<K | V, number>, at: K, speed: V, to: number, time: number, dt: number) => void;

/** Das Szenenbild als großes Plakat an der Rückwand, von der Leuchtleiste angestrahlt. */
export function poster(g: Ctx, picture: Picture) {
  const { width: w, height: h } = g.canvas;
  const s = Math.max(w / picture.width, h / picture.height);
  g.imageSmoothingQuality = "high";
  g.drawImage(picture, (w - picture.width * s) / 2, (h - picture.height * s) * 0.12, picture.width * s, picture.height * s);
  const down = g.createLinearGradient(0, 0, 0, h);
  for (const [at, color] of [
    [0, "#ffdcae38"],
    [0.12, "#ffdcae14"],
    [0.35, "#0003"],
    [1, "#000b"],
  ] as const)
    down.addColorStop(at, color);
  g.fillStyle = down;
  g.fillRect(0, 0, w, h);
  const across = g.createLinearGradient(0, 0, w, 0);
  for (const [at, color] of [
    [0, "#000a"],
    [0.12, "#0000"],
    [0.88, "#0000"],
    [1, "#000a"],
  ] as const)
    across.addColorStop(at, color);
  g.fillStyle = across;
  g.fillRect(0, 0, w, h);
}

const FRONT_Z = 0.62;
interface Pose {
  x: number;
  z: number;
  turn: number;
}

export function createStage(root: T.Group, boxes: Box[], width: number, plane: T.PlaneGeometry, shadow: T.Texture, spring: Spring, start = 0): Stage {
  const first = -width / 2 + 0.95;
  const last = -first;
  const places = [0];
  for (let i = 1; i < boxes.length; i++) places.push(places[i - 1] + (boxes[i - 1].depth + boxes[i].depth) / 2 + AIR);
  const long = places[places.length - 1];
  /** Haben nicht alle Cover nebeneinander Platz, stehen die Hüllen mit dem Rücken nach vorn, und die gewählte kommt heraus wie im Regal. */
  const crowded = long > last - first;
  const row = [0];
  for (let i = 1; i < boxes.length; i++) row.push(row[i - 1] + (boxes[i - 1].wide + boxes[i].wide) / 2 + 0.012);
  const wide = row[row.length - 1] + boxes[0].wide;
  const room = Math.max(...boxes.map((b) => b.depth)) * 1.25 + 0.1;
  /** Ist Platz, steht die gewählte links neben der Reihe und verdeckt keine andere. */
  const beside = wide + room < width - 0.5;
  const pulled = (box: Box, i: number, p: number): Pose => {
    const { out, turn, across } = emerge(p);
    const x = row[i] - row[row.length - 1] / 2 + (beside ? room / 2 : 0);
    const reach = width / 2 - box.depth / 2 - 0.45;
    const z = -box.depth / 2;
    return { x: x + ((beside ? -wide / 2 : clamp(x, -reach, reach)) - x) * across, z: z + (swing({ depth: box.depth, width: box.wide }) - z) * out, turn: Math.PI / 2 + (0.07 - Math.PI / 2) * turn };
  };
  /** Breite Schachteln bleiben ganz im Bild; vorn wirkt das Fach schmaler. */
  const edgeOf = (box: Box, chosen: boolean) => Math.min(last + 0.12, width / 2 - box.depth / 2 - (chosen ? 0.32 : 0.1));
  const poseOf = (i: number, selected: number, p: number): Pose => {
    const box = boxes[i];
    if (crowded) return pulled(box, i, p);
    const d = i - selected;
    const edge = edgeOf(box, !d);
    return { x: clamp(places[i] - long / 2, -edge, edge), z: d ? -0.42 - 0.1 * Math.min(Math.abs(d), 8) : FRONT_Z, turn: d ? Math.sign(d) * -0.1 : 0.07 };
  };
  // let: ob gerade alle in der Reihe bleiben, wechselt mit jedem Flug
  let tucked = false;
  /** So lange bewegen sich die Hüllen noch einzeln, nach dem Zuklappen etwa. */
  let loose = 0;
  const seats = boxes.map((box, i): Seat => {
    const shade = new T.Mesh(plane, new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, opacity: 0.85 }));
    shade.rotation.x = -Math.PI / 2;
    shade.renderOrder = 5;
    root.add(box.group, shade);
    const { x, z, turn } = poseOf(i, start, +(i === start));
    return { box, shade, p: +(i === start), vp: 0, q: +(i === start), vq: 0, x, vx: 0, z, vz: 0, turn, vturn: 0, tilt: i === start ? -0.02 : crowded ? 0 : -0.1, vtilt: 0, lift: 0, vlift: 0, glow: i === start ? 1 : 0.5, vglow: 0 };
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
    open: () => opened?.p ?? 0,
    refresh: () => opened?.model.refresh(),
    places: () => ({ spines: crowded, at: boxes.map((_, i) => poseOf(i, start, 0)) }),
    tuck: (on) => {
      tucked = on;
      return !crowded || seats.every((s) => s.p < 0.05);
    },
    arrive: (held) => {
      loose = 1;
      tucked = held;
      if (held && crowded) for (const s of seats) s.p = s.q = 0;
      seats.forEach((s, i) => Object.assign(s, { ...poseOf(i, start, s.p), glow: 1 }));
    },
    aloft: (k) => void (air = k),
    unfold(i, x, z, page, wait = 0) {
      if (!page) return void (opened && (opened.wanted = false));
      if (opened && opened.i !== i) scrap();
      if (!opened) {
        const model = boxes[i].unfold();
        model.group.rotation.y = Math.PI / 2;
        boxes[i].group.add(model.group);
        opened = { i, x, model, p: 0, vp: 0, wanted: true, wait, z, turning: 0, playing: false, docking: 0 };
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
        const goal = o.wanted && o.wait <= 0 ? 1 : 0;
        // Beim Auspacken folgt ein Schritt auf den anderen; gefedert ginge der erste viel zu schnell und der letzte zu langsam.
        if (o.model.pace) o.p = goal ? Math.min(1, o.p + dt / o.model.pace[0]) : Math.max(0, o.p - dt / o.model.pace[1]);
        else spring(o, "p", "vp", goal, o.wanted ? 0.3 : 0.15, dt);
        // Die Scheibe läuft an, wenn eine Folge startet.
        o.turning += ((o.playing ? SPEED : 0) - o.turning) * Math.min(1, dt * 2);
        const { dock } = o.model;
        o.docking = o.playing ? Math.min(dock?.long ?? 0, o.docking + dt) : Math.max(0, Math.min((dock?.long ?? 0) - 0.7, o.docking) - 1.6 * dt);
        o.model.spin(o.turning * dt, dock ? 0 : o.turning / SPEED);
        o.model.set(clamp(o.p, 0, 1));
        dock?.step(o.docking);
        if (dock && o.docking > 0 && o.docking < dock.long) busy = true;
        if (Math.abs(o.p - (o.wanted ? 1 : 0)) > 0.0008 || Math.abs(o.vp) > 0.002 || o.turning > 0.01) busy = true;
        else if (!o.wanted) scrap();
      }
      loose = opened ? 1 : Math.max(0, loose - dt);
      seats.forEach((s, i) => {
        const d = i - selected;
        if (crowded) {
          const free = !seats.some((o) => o !== s && o.p > CLEAR);
          const back = d || tucked;
          spring(s, "q", "vq", back ? 0 : free ? 1 : PEEK, back ? 0.15 : 0.22, dt);
          spring(s, "p", "vp", s.q, back ? 0.15 : 0.22, dt);
          if (Math.abs(s.p - (back ? 0 : 1)) > 0.0008 || Math.abs(s.vp) > 0.002) busy = true;
        }
        const { x, z, turn } = poseOf(i, selected, clamp(s.p, 0, 1));
        const near = crowded ? smooth(0.2, 1, s.p) : d ? 0 : 1;
        const goal = { x, z, turn, tilt: (crowded ? 0 : -0.1) * (1 - near) - 0.02 * near, lift: crowded ? 0.14 * near : 0, glow: 0.5 + 0.5 * near };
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
        group.position.set(s.x, (tall / 2) * Math.cos(s.tilt) + 0.004 + s.lift, s.z);
        group.rotation.set(s.tilt, s.turn - Math.PI / 2, 0, "XYZ");
        lit(s.glow);
        s.shade.position.set(s.x, 0.004, s.z + 0.12);
        s.shade.scale.set(crowded ? s.box.wide * 1.3 + 1.4 * near : 1.75, 0.85, 1);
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
