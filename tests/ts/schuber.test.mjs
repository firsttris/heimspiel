import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";

import "./umgebung.mjs";

const { dealt, seasonAt, sleeveAt } = await import("../../src/regal/schuber.ts");

/** Ecken im Grundriss; gekippt wird dabei kaum. */
const umriss = ({ pos, quat }, wide, depth) =>
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, z]) => new T.Vector3((x * wide) / 2, 0, (z * depth) / 2).applyQuaternion(quat).add(pos));
/** So tief stecken zwei Kästen ineinander; negativ ist Abstand. */
const tiefe = (a, b) => {
  const achsen = [a, b].flatMap((k) => [1, 3].map((i) => new T.Vector3(k[i].x - k[0].x, 0, k[i].z - k[0].z).normalize()));
  return Math.min(
    ...achsen.map((n) => {
      const [p, q] = [a, b].map((k) => k.map((e) => e.x * n.x + e.z * n.z));
      return Math.min(Math.max(...p) - Math.min(...q), Math.max(...q) - Math.min(...p));
    }),
  );
};
const ablauf = (n, spines) => {
  const breit = 0.3 + 0.012;
  const at = Array.from({ length: n }, (_, i) => (spines ? { x: (i - (n - 1) / 2) * breit + 0.8, z: -0.66 } : { x: (i - (n - 1) / 2) * 1.46, z: i ? -0.52 : 0.62 }));
  return {
    from: { pos: new T.Vector3(-1, 1.3, 1), quat: new T.Quaternion().setFromEuler(new T.Euler(0, -1.27, 0)) },
    show: new T.Vector3(-0.95, 1.17, 0.8),
    size: { wide: Math.min(0.62, 0.25 + 0.04 * n), tall: 1.9, depth: 1.32 },
    away: 5.5,
    seasons: Array.from({ length: n }, () => ({ wide: 0.3, tall: 1.9, depth: 1.32 })),
    places: { spines, at },
  };
};

for (const [n, spines] of [
  [1, false],
  [2, false],
  [3, false],
  [4, false],
  [3, true],
  [5, true],
  [8, true],
  [12, true],
])
  test(`${n} Staffeln, ${spines ? "Rücken" : "Cover"} nach vorn: keine steckt in einer anderen oder im Schuber`, () => {
    const d = ablauf(n, spines);
    for (let t = 0.2; t <= dealt(n, spines); t += 0.01) {
      const kaesten = d.seasons.map((s, i) => {
        const lage = seasonAt(d, i, t);
        // Am Ende steht jede an ihrem eigenen Platz.
        lage.pos.lerp(new T.Vector3(d.places.at[i].x, 0.954, d.places.at[i].z), lage.own);
        return umriss(lage, s.wide * lage.scale.x, s.depth * lage.scale.z);
      });
      kaesten.forEach((a, i) => kaesten.slice(i + 1).forEach((b, j) => assert.ok(tiefe(a, b) < 0.002, `Staffel ${i + 1} und ${i + j + 2} bei ${t.toFixed(2)} s: ${tiefe(a, b).toFixed(3)}`)));
      const schuber = sleeveAt(d, t);
      // Solange sie drinstecken, prüft das der Schlitz; draußen dürfen sie ihn nicht mehr berühren.
      if (!schuber.gone && seasonAt(d, 0, t).scale.x > seasonAt(d, 0, 0).scale.x + 1e-6)
        for (const [i, k] of kaesten.entries()) assert.ok(tiefe(k, umriss(schuber, d.size.wide, d.size.depth)) < 0.002, `Staffel ${i + 1} und Schuber bei ${t.toFixed(2)} s`);
    }
  });
