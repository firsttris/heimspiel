// Schriften und Titel: welche Schrift zu welchem Motiv gehört und wie ein Name gesetzt wird.
import { n, esc } from "./stift.mjs";

/** Breite eines Zeichens, grob, in Schriftgrößen; Großbuchstaben. */
export const WIDTHS = { anton: 0.5, barlow: 0.44, bebas: 0.43, cinzel: 0.72, fredoka: 0.64, montserrat: 0.72, orbitron: 0.8, oswald: 0.55, playfair: 0.67, pixel: 1.02, elite: 0.66, vt: 0.5 };

/** Schrift des Titels je Motiv. */
export const TYPES = {
  berge: { font: "cinzel", color: "#fff3dd" },
  weltall: { font: "orbitron", color: "#eef2ff", spacing: 0.08 },
  stadt: { font: "bebas", color: "#fff", glow: "#ff4fa0", size: 1.15 },
  wald: { font: "playfair", color: "#f2f6df" },
  leuchtturm: { font: "playfair", color: "#fff" },
  wueste: { font: "oswald", color: "#fff0d0", spacing: 0.12 },
  synth: { font: "orbitron", color: "#fff", glow: "#35e0ff", skew: -8 },
  formen: { font: "anton", color: "#17151c", plate: true },
  tiefsee: { font: "montserrat", color: "#e4fbff", spacing: 0.16 },
  polarlicht: { font: "barlow", color: "#fff", spacing: 0.2, size: 1.15 },
  burg: { font: "cinzel", color: "#ffe9b8" },
  gleise: { font: "elite", color: "#ffeed0" },
  inseln: { font: "fredoka", color: "#fff", stroke: "#2a3a70" },
  vulkan: { font: "anton", color: "#ffe2b0", glow: "#ff5a1a" },
  pixel: { font: "pixel", color: "#ffe45c", stroke: "#2a1040", size: 0.78 },
};

/** Teilt den Titel in höchstens drei Zeilen, die in `width` passen, und sagt, wie groß. */
export function fit(text, font, width, max, spacing = 0) {
  const words = text.split(" ");
  const long = Math.max(...words.map((x) => x.length));
  const per = WIDTHS[font] + spacing;
  // let: bei mehr als drei Zeilen kleiner
  let size = Math.min(max, width / (long * per));
  const lines = [];
  for (const word of words) {
    const last = lines[lines.length - 1];
    if (last !== undefined && (last.length + 1 + word.length) * per * size <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  if (lines.length > 3) size *= 3 / lines.length;
  return { lines, size };
}

export const text = (x, y, size, font, fill, content, { anchor = "middle", spacing = 0, extra = "", limit } = {}) =>
  `<text x="${n(x)}" y="${n(y)}" font-family="${font}" font-size="${n(size)}" fill="${fill}" text-anchor="${anchor}" letter-spacing="${n(spacing * size)}" ${limit ? `textLength="${n(limit)}" lengthAdjust="spacingAndGlyphs"` : ""} ${extra}>${esc(content)}</text>`;

/** Der Schriftzug eines Titels in der Mitte von (x, y). */
export function lettering(a, scene, title, x, y, width, max, anchor = "middle", minTop = 0) {
  const t = TYPES[scene];
  const upper = t.font === "playfair" || t.font === "fredoka" ? title : title.toUpperCase();
  const spacing = t.spacing ?? 0.01;
  const { lines, size } = fit(upper, t.font, width, max * (t.size ?? 1), spacing);
  const step = size * (t.font === "pixel" ? 1.5 : 1.08);
  // Bei drei Zeilen darf der Titel nicht oben hinauslaufen.
  const mid = Math.max(y, minTop + (lines.length * step) / 2);
  const first = mid - ((lines.length - 1) * step) / 2 + size * 0.34;
  const guess = (line) => line.length * (WIDTHS[t.font] + spacing) * size;
  const limit = (line) => (guess(line) > width ? width : undefined);
  const out = [];
  lines.forEach((line, i) => {
    const o = { anchor, spacing, limit: limit(line) };
    const yy = first + i * step;
    if (t.glow) out.push(text(x, yy, size, t.font, t.glow, line, { ...o, extra: `stroke="${t.glow}" stroke-width="${n(size * 0.12)}" opacity="0.85" ${a.blur(size * 0.14)}` }));
    out.push(text(x, yy + size * 0.06, size, t.font, "#000", line, { ...o, extra: `opacity="0.55" ${a.blur(size * 0.07)}` }));
    out.push(text(x, yy, size, t.font, t.color, line, { ...o, extra: t.stroke ? `stroke="${t.stroke}" stroke-width="${n(size * (t.font === "pixel" ? 0.22 : 0.16))}" paint-order="stroke" stroke-linejoin="round"` : "" }));
  });
  const markup = t.skew ? `<g transform="translate(${n(x)} ${n(y)}) skewX(${t.skew}) translate(${n(-x)} ${n(-y)})">${out.join("")}</g>` : out.join("");
  return { markup, font: t.font, height: lines.length * step, size, lines, plate: t.plate, y: mid };
}
