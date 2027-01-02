// Wo jede Hülle im Regal steht, und wie schief.
import * as T from "three";

import { PITCH, hash } from "./shape";
import type { Item } from "./types";

/** So viel Platz braucht die Beschreibung neben einer kurzen Reihe. */
const BOX = 2.2;

export interface Case3d extends Item {
  /** Bestimmt den Druck; die Staffeln einer Serie sehen darum alle gleich aus. */
  n: number;
  /** Bestimmt, wie sie im Regal steht. */
  j: number;
  row: number;
  /** Etwas kleiner als das Maß der Hülle, wie bei echten. */
  tall: number;
  left: number;
  depthOffset: number;
  lean: number;
  yaw: number;
  /** Mitte des Rückens. */
  x: number;
  base: T.Matrix4;
}
export interface Row {
  from: number;
  to: number;
  y: number;
}

function stand(it: Case3d) {
  it.base = new T.Matrix4().makeTranslation(it.left, 0, it.depthOffset).multiply(new T.Matrix4().makeRotationZ(it.lean)).multiply(new T.Matrix4().makeRotationY(it.yaw));
  it.x = new T.Vector3(it.case.width / 2, it.tall / 2, 0).applyMatrix4(it.base).x;
}
/** Am Ende eines Bretts ist etwas Luft: Die letzten kippen dagegen. */
function tip(items: Case3d[], row: Row, x: number, width: number) {
  if (row.to - row.from < 3) return;
  const last = items[row.to];
  const many = 1 + (last.j % 3);
  const a = Math.min(0.15, 0.07 + ((last.j >>> 4) % 4) * 0.02);
  if (width - x < last.tall * Math.sin(a) + 0.08) return;
  let left = items[row.to - many + 1].left + last.tall * Math.sin(a);
  for (let k = 0; k < many; k++) {
    const it = items[row.to - many + 1 + k];
    it.lean = a - k * 0.004;
    it.left = left;
    it.yaw = 0;
    left += it.case.width / Math.cos(a) + 0.006;
  }
}
/** Verteilt alles auf Bretter dieser Breite. `apart`: Stehen nur wenige Titel auf einem einzelnen Brett (`board`), ist links daneben Platz für die gewählte Hülle. */
export function arrange(list: Item[], width: number, board: boolean): { items: Case3d[]; rows: Row[]; apart?: number } {
  const spare = 0.42;
  const items = list.map((x): Case3d => {
    const n = hash(x.name);
    return { ...x, n, j: hash(x.name + (x.label ?? "")), row: 0, tall: x.case.height * [1, 1, 1, 1, 0.99, 0.985, 0.972][n % 7], left: 0, depthOffset: 0, lean: 0, yaw: 0, x: 0, base: new T.Matrix4() };
  });
  const rows: Row[] = [];
  let lead = 0.09;
  let apart: number | undefined;
  if (board && items.length) {
    const cover = Math.max(...items.map((it) => it.case.depth)) * 1.25 + 0.15;
    const spare = width - cover - items.reduce((sum, it) => sum + it.case.width + 0.012, 0) - BOX;
    if (spare > 0.6) {
      lead = spare / 2 + cover;
      apart = -width / 2 + spare / 2 + cover / 2;
    }
  }
  let x = Infinity;
  let row: Row | undefined;
  let since = 0;
  items.forEach((it, i) => {
    const w = it.case.width;
    let lean = 0;
    if (!row || x + w > width - spare) {
      if (row) tip(items, row, x, width);
      row = { from: i, to: i, y: -rows.length * PITCH };
      rows.push(row);
      x = lead;
      since = 0;
    } else if (since > 13 && it.j % 9 === 0 && x + w + 0.3 < width - spare) {
      // Ab und zu lehnt mitten in der Reihe eine an der vorigen.
      lean = 0.045 + ((it.j >>> 6) % 5) * 0.012;
      x += it.tall * Math.sin(lean);
      since = 0;
    }
    since++;
    it.row = rows.length - 1;
    it.lean = lean || (((it.j >>> 2) % 7) - 3) * 0.0011;
    it.depthOffset = -((it.j >>> 5) % 9) * 0.0065 + ((it.j >>> 9) % 23 === 0 ? 0.035 : 0);
    it.yaw = (((it.j >>> 7) % 11) - 5) * 0.0022;
    it.left = -width / 2 + x;
    x += w * Math.cos(it.lean) + 0.0075 + ((it.j >>> 4) % 6 === 0 ? 0.008 : 0);
    row.to = i;
  });
  if (row) tip(items, row, x, width);
  items.forEach(stand);
  return { items, rows, apart };
}
