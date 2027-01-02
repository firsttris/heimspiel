// Die Staffeln kommen aus dem Schuber und gehen wieder hinein. Sie bleiben dabei ein Stapel: Erst gleiten sie dünn und dicht
// nebeneinander heraus, dann rückt der Schuber weg, und der Stapel fächert sich als Ganzes auf. So steckt nie eine in der anderen.
import * as T from "three";

import { smooth, smoother } from "./shape";

/** Dicke der Pappe. */
export const WALL_OF_BOX = 0.014;
/** Der Schuber dreht seine Öffnung her, die erste Staffel gleitet los, jede braucht so lange, dann fächern sie auf und stellen sich hin. */
const [SHOW_S, OUT_FROM, SLIDE_S, FAN_S, SETTLE_S] = [0.45, 0.34, 0.44, 0.6, 0.25];
/** So viel Luft ist zwischen den aufgefächerten: in der Reihe wie im Fach, hintereinander mehr. */
const [IN_ROW, BEHIND] = [0.012, 0.08];
const SHOWN = new T.Quaternion().setFromEuler(new T.Euler(0.02, -Math.PI / 2 - 0.62, 0));
/** Cover nach vorn oder Rücken nach vorn. */
const COVERS = new T.Quaternion().setFromEuler(new T.Euler(0, -Math.PI / 2, 0));
const SPINES = new T.Quaternion();

const gapOf = (n: number) => Math.min(0.07, 0.3 / Math.max(1, n - 1));
/** Ab hier sind alle draußen. */
const outAt = (n: number) => OUT_FROM + gapOf(n) * (n - 1) + SLIDE_S;
/** So lange dauert es, bis alle Staffeln aus dem Schuber an ihrem Platz sind. */
export const dealt = (n: number, spines: boolean) => outAt(n) + FAN_S + (spines ? 0 : SETTLE_S);

export interface Deal {
  /** Wo der Schuber herkommt. */
  from: { pos: T.Vector3; quat: T.Quaternion };
  /** Wo er sich öffnet. */
  show: T.Vector3;
  size: { wide: number; tall: number; depth: number };
  /** So weit muss er nach links, bis er aus dem Bild ist. */
  away: number;
  seasons: { wide: number; tall: number; depth: number }[];
  /** Wo sie im Fach stehen; `spines`: mit dem Rücken nach vorn in einer Reihe. */
  places: { spines: boolean; at: { x: number; z: number }[] };
}
interface Lie {
  pos: T.Vector3;
  quat: T.Quaternion;
}

/** Lage des Schubers; `gone` heißt aus dem Bild. */
export function sleeveAt(d: Deal, t: number): Lie & { gone: boolean } {
  const show = smoother(0, SHOW_S, t);
  const all = outAt(d.seasons.length);
  const away = smooth(all - 0.06, all + 0.44, t);
  const pos = d.from.pos.clone().lerp(d.show, show);
  pos.x -= away * d.away;
  return { pos, quat: d.from.quat.clone().slerp(SHOWN, show), gone: away > 0.999 };
}

/** Lage der Staffel `i`; `own` blendet zu ihrem Platz im Fach über. */
export function seasonAt(d: Deal, i: number, t: number): Lie & { scale: T.Vector3; own: number; seen: boolean } {
  const n = d.seasons.length;
  const show = smoother(0, SHOW_S, t);
  const quat = d.from.quat.clone().slerp(SHOWN, show);
  const box = d.seasons[i];
  const inside = { thick: (d.size.wide - 2 * WALL_OF_BOX) / n, tall: d.size.tall - 3 * WALL_OF_BOX, depth: d.size.depth - 3 * WALL_OF_BOX };
  // Vorn im Schuber steckt die letzte: Sie kommt zuerst und steht am Ende ganz rechts.
  const rank = n - 1 - i;
  const out = smoother(OUT_FROM + rank * gapOf(n), OUT_FROM + rank * gapOf(n) + SLIDE_S, t);
  const k = smoother(outAt(n), outAt(n) + FAN_S, t);
  const { spines, at } = d.places;
  // Cover drehen sich erst nach vorn und rücken dann auseinander, sonst streifen sie sich.
  const grown = spines ? k : smooth(0, 0.45, k);
  const aside = spines ? 0 : smooth(0.25, 1, k);
  const loose = spines ? IN_ROW : BEHIND;
  const thin = (i - (n - 1) / 2) * inside.thick;
  const full = at.length > 1 ? d.seasons.slice(0, i).reduce((sum, s) => sum + s.wide + loose, box.wide / 2) - d.seasons.reduce((sum, s) => sum + s.wide + loose, -loose) / 2 : 0;
  // Mitte des Stapels: vor der Öffnung, dann die Mitte aller Plätze.
  const mouth = new T.Vector3(0, 0, -d.size.depth * 1.12 * out).applyQuaternion(quat).add(d.from.pos.clone().lerp(d.show, show));
  const middle = new T.Vector3((at[0].x + at[n - 1].x) / 2, box.tall / 2 + 0.004, spines ? at[0].z : Math.max(...at.map((p) => p.z)));
  const pos = mouth.lerp(middle, k);
  quat.slerp(spines ? SPINES : COVERS, grown);
  pos.add(new T.Vector3(thin + (full - thin) * grown, 0, 0).applyQuaternion(quat));
  pos.x += (at[i].x - middle.x) * aside;
  const fit = (is: number, room: number) => 1 + (Math.min(1, room / is) - 1) * (1 - grown);
  return {
    pos,
    quat,
    scale: new T.Vector3(fit(box.wide, inside.thick * 0.96), fit(box.tall, inside.tall), fit(box.depth, inside.depth)),
    own: spines ? 0 : smoother(outAt(n) + 0.85 * FAN_S, dealt(n, spines), t),
    seen: t > SHOW_S * 0.3,
  };
}
