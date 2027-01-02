// Erzeugt alle Bilder der Demo als SVG: Cover, große Bilder, Standbilder und Logos zu erfundenen Titeln.
// Nichts davon stammt von anderen. Die Schriften sind die aus dem Regal (regal/schriften, OFL und Apache) und
// stecken in jedem Bild, damit es überall gleich aussieht.
import { BAUTEN } from "./kunst/motive-bauten.mjs";
import { NATUR } from "./kunst/motive-natur.mjs";
import { TYPES, fit, text, lettering } from "./kunst/schrift.mjs";
import { Art, n, rect, circle, path, poly, reihe } from "./kunst/stift.mjs";

const SCENES = { ...NATUR, ...BAUTEN };

/** Farben je Motiv; die erste Reihe, die zum Titel passt, sonst eine nach dem Namen. */
const PALETTES = {
  berge: [
    ["#10163a", "#5b3a78", "#f2a17a", "#ffe2b0", "#3a3160", "#1b1a33"],
    ["#04202c", "#14606b", "#a8e0c8", "#f4fbe4", "#1f5560", "#0d2b33"],
    ["#2a0f14", "#8c2f36", "#ffb062", "#ffe9a8", "#5c2130", "#2a101c"],
  ],
  weltall: [
    ["#050414", "#141040", "#7a2fd0", "#2a66c8", "#f0a36a", "#f7dcae"],
    ["#02100f", "#062a2e", "#17a08a", "#1a5a80", "#b8f0d0", "#e8f7c0"],
    ["#12040c", "#2c0a24", "#d03a6a", "#6a2a90", "#ffd08a", "#ffe8c0"],
  ],
  stadt: [
    ["#0b0828", "#2a1458", "#a8327a", "#ffd9a0", "#ffd166", "#4be0e8"],
    ["#04121f", "#0d3350", "#1f7f8c", "#e6fbff", "#8ef0ff", "#ff7aa8"],
    ["#1a0508", "#4a1018", "#c8502c", "#ffe6b8", "#ffc15e", "#ff7a5c"],
  ],
  wald: [
    ["#0c1f1c", "#1f4a3a", "#c9e6a0", "#2a5645", "#11261f"],
    ["#0d1226", "#2c3a66", "#9ec4e8", "#27345a", "#121a33"],
    ["#2a1208", "#6a2c14", "#ffc270", "#6b3418", "#2c140a"],
  ],
  leuchtturm: [
    ["#070b22", "#1a2a5c", "#6a5a8c", "#0f1c3c", "#c8d8ff"],
    ["#0a2430", "#2a6a70", "#f0a878", "#123844", "#ffe0c0"],
  ],
  wueste: [
    ["#1c0d30", "#8a2f58", "#f28a50", "#ffd880", "#c0485a", "#7a2c48", "#3e1830"],
    ["#0c2a44", "#4a7a90", "#f4c488", "#fff0c0", "#d89060", "#a05a3a", "#5a2e24"],
  ],
  synth: [
    ["#0a0322", "#2c0a5a", "#a01a78", "#ff2d8e", "#ffd45e", "#35e0ff"],
    ["#050a24", "#10245a", "#5a2a90", "#ff6a2a", "#ffe070", "#c04aff"],
  ],
  formen: [
    ["#efe4cf", "#c8412f", "#1f4e79", "#e3a72f", "#2a2a30", "#17151c"],
    ["#14222e", "#e8603c", "#f2d06b", "#5aa89a", "#eae2d0", "#0b0d12"],
    ["#d9e4dd", "#2f5d50", "#d1495b", "#edae49", "#30323d", "#1b1c22"],
  ],
  tiefsee: [["#0a5a78", "#073a58", "#03121f", "#a8f0ff", "#123e5c", "#5ab8c8"]],
  polarlicht: [
    ["#040a1e", "#123056", "#42e8a4", "#7a6cff", "#52638c", "#1c2848"],
    ["#0a0620", "#2c1852", "#ff6ac0", "#4ad8e0", "#6a5c94", "#2a2250"],
  ],
  burg: [
    ["#0d0a2a", "#33205c", "#9a5a8c", "#ffe8c0", "#241a44"],
    ["#04161e", "#0f3a48", "#5aa08c", "#eafff0", "#0c2630"],
  ],
  gleise: [["#1a1038", "#8a3a62", "#ff9a52", "#ffe290", "#5a2444", "#5c2a1c"]],
  inseln: [
    ["#2f7fd0", "#7cc4ee", "#ffe4c0", "#8a5a3a", "#43291c", "#79b648", "#3f8a3a"],
    ["#5a4ab0", "#b884d0", "#ffd0a8", "#7a4a5a", "#372238", "#5ea878", "#2f7058"],
  ],
  vulkan: [["#160608", "#5a1414", "#d8521c", "#ff6a1f", "#3a1216", "#ffd05a"]],
  pixel: [
    ["#1c1c4c", "#2c2c74", "#44449c", "#6c5cbc", "#a874c4", "#e894b4", "#fff2c0", "#4c3c7c", "#2c2454", "#7c4424", "#54b44c", "#d89030"],
    ["#0c3c74", "#14589c", "#2078c0", "#3c9cdc", "#6cc0ec", "#a8e0f4", "#fffbe0", "#2c8458", "#1c5c40", "#8c5430", "#88d048", "#e0a038"],
    ["#140c20", "#2c1430", "#4c1c38", "#7c2838", "#b44030", "#e87028", "#ffe880", "#5c1c30", "#30101c", "#403038", "#a83c30", "#c86428"],
  ],
};

function scene(w, h, { title, motif, variant = 0, seed = title, fx = 0.5 }) {
  const a = new Art(w, h, seed);
  const list = PALETTES[motif];
  SCENES[motif](a, list[variant % list.length], fx);
  return a;
}

/** Hochkantes Cover, 2:3. `kicker` steht klein über dem Titel. */
export function cover({ title, motif, variant, kicker, studio, w = 600, h = 900, seed }) {
  const a = scene(w, h, { title, motif, variant, seed });
  const u = Math.min(w, h);
  const plate = TYPES[motif].plate;
  const y = h * (plate ? 0.825 : h / w < 1.2 ? 0.17 : 0.15);
  if (plate) a.add(rect(0, h * 0.72, w, h * 0.28, "#efe6d4"), rect(0, h * 0.72, w, h * 0.012, "#17151c"));
  else {
    a.add(
      rect(
        0,
        0,
        w,
        h * 0.36,
        a.grad([
          ["#000", 0, 0.62],
          ["#000", 1, 0],
        ]),
      ),
    );
    a.add(
      rect(
        0,
        h * 0.82,
        w,
        h * 0.18,
        a.grad([
          ["#000", 0, 0],
          ["#000", 1, 0.75],
        ]),
      ),
    );
  }
  const mark = lettering(a, motif, title, w / 2, y, w * 0.86, u * 0.16, "middle", plate ? 0 : h * (kicker ? 0.1 : 0.065));
  // Ein dreizeiliger Titel reicht ins Motiv; dahinter wird es ruhiger.
  if (!plate && mark.lines.length > 2) a.add(`<ellipse cx="${n(w / 2)}" cy="${n(mark.y)}" rx="${n(w * 0.5)}" ry="${n(mark.height * 0.62)}" fill="#000" opacity="0.5" ${a.blur(u * 0.07)}/>`);
  a.add(mark.markup);
  const fonts = [mark.font, "barlow"];
  const small = (yy, content, color, size, spacing) => a.add(text(w / 2, yy, size, "barlow", color, content.toUpperCase(), { spacing }));
  if (kicker) small(plate ? h * 0.765 : mark.y - mark.height / 2 - u * 0.03, kicker, plate ? "#17151c" : "#ffffffd0", u * 0.04, 0.34);
  if (studio) small(h * 0.965, studio, plate ? "#17151c99" : "#ffffff99", u * 0.03, 0.42);
  return a.svg(fonts);
}

/** Breites Bild ohne Schrift; das Motiv steht rechts, dort bleibt es auf der Startseite frei. */
export function wide({ title, motif, variant, w = 1920, h = 1080, fx = 0.66, seed }) {
  return scene(w, h, { title, motif, variant, fx, seed: seed ?? `${title} weit` }).svg();
}

/** Standbild aus dem Spiel oder Film: dasselbe Motiv von anderer Stelle, auf Wunsch mit Anzeigen. */
export function still({ title, motif, variant, index = 0, hud = false, w = 1280, h = 720 }) {
  const a = scene(w, h, { title, motif, variant, fx: [0.34, 0.6, 0.74, 0.46, 0.26, 0.68][index % 6], seed: `${title} bild ${index}` });
  if (!hud) return a.svg();
  const u = h;
  a.add(rect(u * 0.04, u * 0.04, u * 0.42, u * 0.11, "#0008", `rx="${n(u * 0.02)}"`));
  for (const i of reihe(0, 5)) a.add(circle(u * 0.085 + i * u * 0.052, u * 0.075, u * 0.018, i < 4 - (index % 2) ? "#ff5a64" : "#ffffff40"));
  a.add(rect(u * 0.065, u * 0.11, u * 0.36, u * 0.018, "#ffffff30", `rx="${n(u * 0.009)}"`), rect(u * 0.065, u * 0.11, u * (0.16 + 0.05 * (index % 4)), u * 0.018, "#4fd3ff", `rx="${n(u * 0.009)}"`));
  a.add(text(w - u * 0.05, u * 0.095, u * 0.05, "barlow", "#fff", `${(1240 + index * 873).toLocaleString("de-DE")} PUNKTE`, { anchor: "end", spacing: 0.08 }));
  a.add(
    circle(w - u * 0.14, h - u * 0.14, u * 0.1, "#0008", 'stroke="#ffffff90" stroke-width="3"'),
    circle(w - u * 0.16, h - u * 0.17, u * 0.012, "#ffd23e"),
    poly(
      [
        [w - u * 0.14, h - u * 0.165],
        [w - u * 0.126, h - u * 0.125],
        [w - u * 0.154, h - u * 0.125],
      ],
      "#fff",
    ),
  );
  return a.svg(["barlow"]);
}

/** Nur der Schriftzug, durchsichtig, für die großen Anzeigen. */
export function logo({ title, motif, w = 900, h = 300 }) {
  const a = new Art(w, h, title);
  const t = TYPES[motif];
  const colored = t.plate ? "formen-hell" : motif;
  if (t.plate) TYPES[colored] = { ...t, color: "#fff4e0", plate: false };
  const mark = lettering(a, colored, title, w * 0.02, h / 2, w * 0.94, h * 0.5, "start");
  a.add(mark.markup);
  return a.svg([mark.font], false);
}

/** Zeichen eines erfundenen Senders: Bildmarke und Name, durchsichtig. */
export function sender({ name, mark = 0, color = "#fff", tone = color, ground, w = 400, h = 300 }) {
  const a = new Art(w, h, name);
  // Das Radio zeigt Zeichen auf Weiß; dort brauchen sie ihren eigenen Grund.
  if (ground) a.add(rect(0, 0, w, h, ground));
  const [x, y, s] = [w / 2, h * 0.38, h * 0.165];
  const marks = [
    () => a.add(circle(x, y, s, "none", `stroke="${tone}" stroke-width="${s * 0.22}"`), circle(x, y, s * 0.35, tone)),
    () =>
      a.add(
        poly(
          [
            [x - s, y + s * 0.8],
            [x, y - s],
            [x + s, y + s * 0.8],
          ],
          tone,
        ),
        rect(x - s * 0.62, y + s * 0.24, s * 1.24, s * 0.18, "#0b0b0d"),
      ),
    () => a.add(...[0, 1, 2, 3, 4].map((i) => rect(x - s + i * s * 0.45, y - s * [0.4, 0.9, 0.6, 1, 0.5][i], s * 0.22, s * [0.8, 1.8, 1.2, 2, 1][i], tone, `rx="${s * 0.11}"`))),
    () =>
      a.add(
        path(`M${x - s} ${y}q${s * 0.5} ${-s} ${s} 0t${s} 0`, "none", `stroke="${tone}" stroke-width="${s * 0.26}" stroke-linecap="round"`),
        path(`M${x - s} ${y + s * 0.55}q${s * 0.5} ${-s} ${s} 0t${s} 0`, "none", `stroke="${tone}" stroke-width="${s * 0.14}" stroke-linecap="round" opacity="0.6"`),
      ),
    () =>
      a.add(
        rect(x - s, y - s * 0.8, s * 2, s * 1.6, "none", `stroke="${tone}" stroke-width="${s * 0.2}" rx="${s * 0.35}"`),
        poly(
          [
            [x - s * 0.28, y - s * 0.4],
            [x + s * 0.44, y],
            [x - s * 0.28, y + s * 0.4],
          ],
          tone,
        ),
      ),
    () => a.add(...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => rect(x - s * 0.08, y - s * 1.05, s * 0.16, s * 0.45, tone, `rx="${s * 0.08}" transform="rotate(${i * 45} ${x} ${y})"`)), circle(x, y, s * 0.4, tone)),
  ];
  marks[mark % marks.length]();
  const { lines, size } = fit(name.toUpperCase(), "montserrat", w * 0.9, h * 0.15, 0.04);
  lines.forEach((line, i) => a.add(text(w / 2, h * (lines.length > 1 ? 0.72 : 0.79) + i * size * 1.1, size, "montserrat", color, line, { spacing: 0.04, extra: 'font-weight="800"' })));
  return a.svg(["montserrat"], false);
}

/** Schriftzug einer Konsole: nur der Name, schlicht gesetzt. */
export function wordmark(name) {
  const w = Math.round(name.length * 66 + 60);
  const a = new Art(w, 140, name);
  a.add(text(w / 2, 108, 120, "barlow", "#fff", name.toUpperCase(), { spacing: 0.04, limit: w - 30 }));
  return a.svg(["barlow"], false);
}

export const MOTIFS = Object.keys(SCENES);
