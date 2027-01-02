// Das Werkzeug zum Zeichnen: Formen als SVG, Verläufe, Leuchten und ein Zufall, der sich wiederholt.
import { face } from "./dateien.mjs";

/** von, von + schritt, … bis vor `bis`. */
export const reihe = (von, bis, schritt = 1) => Array.from({ length: Math.max(0, Math.ceil((bis - von) / schritt)) }, (_, i) => von + i * schritt);

export function random(seed) {
  // let: Zustand des Zufalls
  let s = 2166136261;
  for (const c of String(seed)) s = Math.imul(s ^ c.charCodeAt(0), 16777619);
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    // let: Rechenschritte des Zufalls (mulberry32)
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const n = (x) => Math.round(x * 10) / 10;
export const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
export const rect = (x, y, w, h, fill, extra = "") => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}" ${extra}/>`;
export const circle = (x, y, r, fill, extra = "") => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" ${extra}/>`;
export const path = (d, fill, extra = "") => `<path d="${d}" fill="${fill}" ${extra}/>`;
export const poly = (pts, fill, extra = "") => `<polygon points="${pts.map((p) => p.map(n).join(",")).join(" ")}" fill="${fill}" ${extra}/>`;

export class Art {
  constructor(w, h, seed) {
    this.w = w;
    this.h = h;
    this.r = random(seed);
    this.defs = [];
    this.out = [];
    this.id = 0;
    /** Kleinstes Maß, danach richten sich die Motive. */
    this.u = Math.min(w, h);
  }
  add(...x) {
    this.out.push(...x);
  }
  grad(stops, dir = [0, 0, 0, 1]) {
    const id = `g${this.id++}`;
    const s = stops
      .map((c, i) => {
        const [color, at, a] = Array.isArray(c) ? c : [c, i / (stops.length - 1)];
        return `<stop offset="${at}" stop-color="${color}" ${a === undefined ? "" : `stop-opacity="${a}"`}/>`;
      })
      .join("");
    this.defs.push(`<linearGradient id="${id}" x1="${dir[0]}" y1="${dir[1]}" x2="${dir[2]}" y2="${dir[3]}">${s}</linearGradient>`);
    return `url(#${id})`;
  }
  glow(color, a = 1, mid = 0.35) {
    const id = `g${this.id++}`;
    this.defs.push(
      `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${a}"/><stop offset="${mid}" stop-color="${color}" stop-opacity="${a * 0.45}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`,
    );
    return `url(#${id})`;
  }
  blur(s) {
    const id = `f${this.id++}`;
    this.defs.push(`<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${n(s)}"/></filter>`);
    return `filter="url(#${id})"`;
  }
  sky(...stops) {
    this.add(rect(0, 0, this.w, this.h, this.grad(stops)));
  }
  stars(count, until = 0.6, color = "#fff") {
    const { r, w, h, u } = this;
    for (const _i of reihe(0, count)) this.add(circle(r() * w, r() ** 1.3 * h * until, (0.0008 + r() ** 5 * 0.004) * u, color, `opacity="${n(0.3 + r() * 0.7)}"`));
  }
  orb(x, y, rad, color, halo = color) {
    this.add(circle(x, y, rad * 3.2, this.glow(halo, 0.55)), circle(x, y, rad, color));
  }
  /** Zackige oder weiche Bergkette von `y` mit Ausschlag `amp` bis zum unteren Rand. */
  ridge(y, amp, fill, { rough = 0.55, steps = 7, soft = false, extra = "" } = {}) {
    const { r, w, h } = this;
    // let: jede Runde teilt die Linie weiter
    let pts = [
      [0, y + (r() - 0.5) * amp],
      [w, y + (r() - 0.5) * amp],
    ];
    // let: der Ausschlag wird je Runde kleiner
    let spread = amp;
    for (const _k of reihe(0, soft ? 3 : steps - 2)) {
      const next = [pts[0]];
      for (const i of reihe(1, pts.length)) {
        next.push([(pts[i - 1][0] + pts[i][0]) / 2, (pts[i - 1][1] + pts[i][1]) / 2 + (r() - 0.5) * spread], pts[i]);
      }
      pts = next;
      spread *= soft ? 0.5 : rough;
    }
    // let: Pfad wächst Punkt für Punkt
    let d = `M0 ${n(h)}L${n(pts[0][0])} ${n(pts[0][1])}`;
    if (soft) for (const i of reihe(1, pts.length)) d += `Q${n(pts[i - 1][0])} ${n(pts[i - 1][1])} ${n((pts[i - 1][0] + pts[i][0]) / 2)} ${n((pts[i - 1][1] + pts[i][1]) / 2)}`;
    else for (const p of pts.slice(1)) d += `L${n(p[0])} ${n(p[1])}`;
    this.add(path(`${d}L${w} ${n(pts[pts.length - 1][1])}L${w} ${h}Z`, fill, extra));
    return pts;
  }
  pine(x, y, size, fill) {
    const t = [];
    for (const i of reihe(0, 4)) {
      const top = y - size + (i * size) / 5.2;
      const half = size * (0.1 + i * 0.055);
      t.push(
        poly(
          [
            [x, top],
            [x + half, top + size * 0.34],
            [x - half, top + size * 0.34],
          ],
          fill,
        ),
      );
    }
    this.add(...t, rect(x - size * 0.025, y - size * 0.15, size * 0.05, size * 0.2, fill));
  }
  pines(y, count, size, fill, jitter = 0.04) {
    for (const i of reihe(0, count)) this.pine(((i + this.r()) / count) * this.w * 1.1 - this.w * 0.05, y + this.r() * this.h * jitter, size * (0.55 + this.r() * 0.7), fill);
  }
  /** Kleine Person von hinten mit Umhang. */
  figure(x, y, s, fill) {
    this.add(
      circle(x, y - s * 0.86, s * 0.11, fill),
      path(
        `M${n(x - s * 0.1)} ${n(y - s * 0.76)}Q${n(x - s * 0.34)} ${n(y - s * 0.3)} ${n(x - s * 0.3)} ${n(y - s * 0.08)}L${n(x + s * 0.24)} ${n(y - s * 0.1)}Q${n(x + s * 0.2)} ${n(y - s * 0.5)} ${n(x + s * 0.1)} ${n(y - s * 0.76)}Z`,
        fill,
      ),
      rect(x - s * 0.13, y - s * 0.14, s * 0.08, s * 0.14, fill),
      rect(x + s * 0.04, y - s * 0.14, s * 0.08, s * 0.14, fill),
    );
  }
  birds(x, y, s, fill, count = 5) {
    for (const _i of reihe(0, count)) {
      const [bx, by, k] = [x + (this.r() - 0.5) * s * 6, y + (this.r() - 0.5) * s * 3, s * (0.4 + this.r() * 0.6)];
      this.add(path(`M${n(bx - k)} ${n(by)}Q${n(bx - k / 2)} ${n(by - k * 0.6)} ${n(bx)} ${n(by)}Q${n(bx + k / 2)} ${n(by - k * 0.6)} ${n(bx + k)} ${n(by)}`, "none", `stroke="${fill}" stroke-width="${n(k * 0.17)}" stroke-linecap="round"`));
    }
  }
  svg(fonts = [], grain = true) {
    const noise = grain
      ? `<filter id="korn" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0.55 0"/></filter>`
      : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}"><style>${fonts.map(face).join("")}</style><defs>${noise}${this.defs.join("")}</defs>${this.out.join("")}${grain ? rect(0, 0, this.w, this.h, "#888", 'filter="url(#korn)" opacity="0.2" style="mix-blend-mode:overlay"') : ""}</svg>`;
  }
}

/* ---------- Motive. `fx`: wo das Hauptmotiv steht, als Anteil der Breite. ---------- */
