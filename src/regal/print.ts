// Was auf den Hüllen gedruckt ist: Rücken, Cover und die Farben dazu.
import type { Case, Item } from "./types";

export type Ctx = CanvasRenderingContext2D;
export interface Colors { main: string; accent: string }
export const PLAIN: Colors = { main: "#2a2a30", accent: "#d8d2cc" };

/** `size` gleicht aus, dass Schriften verschieden groß wirken; `caps` stehen nur in Großbuchstaben. */
const FONTS: Record<string, { file: string; size: number; caps?: boolean; weight?: number }> = {
  Anton: { file: "anton", size: 1, caps: true },
  Playfair: { file: "playfair-display", size: 0.9, weight: 600 },
  Montserrat: { file: "montserrat", size: 0.8 },
  Cinzel: { file: "cinzel", size: 0.84, caps: true },
  Oswald: { file: "oswald", size: 0.92, caps: true },
  Orbitron: { file: "orbitron", size: 0.7, caps: true },
  Elite: { file: "special-elite", size: 0.84 },
  Bebas: { file: "bebas-neue", size: 1.14, caps: true },
  Fredoka: { file: "fredoka", size: 0.92 },
  Barlow: { file: "barlow-condensed", size: 1.04, weight: 600 },
};
const NAMES = Object.keys(FONTS);
const GENRES: Record<string, string> = {
  Action: "Anton", Drama: "Playfair", Komödie: "Montserrat", Abenteuer: "Cinzel", Thriller: "Oswald", "Science Fiction": "Orbitron", Krimi: "Elite",
  Horror: "Bebas", Animation: "Fredoka", Fantasy: "Cinzel", Liebesfilm: "Playfair", Mystery: "Elite", Kriegsfilm: "Bebas", Familie: "Fredoka",
  Historie: "Cinzel", Western: "Elite", Musik: "Barlow", Dokumentarfilm: "Barlow",
};
export const fontFor = (item: Item, n: number) => GENRES[item.genre ?? ""] ?? NAMES[n % NAMES.length];
/** Eigene Namen, damit sie sich nicht mit Schriften von Steam überschneiden. */
const face = (name: string) => `Regal${name}`;
export const loadFonts = (view: Window & typeof globalThis, base: string) =>
  Promise.all(NAMES.map(async (n) => view.document.fonts.add(await new view.FontFace(face(n), `url(${base}/${FONTS[n].file}.woff2)`).load())));

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (c: number[]) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
const hex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/** Die prägende Farbe eines Covers und eine, die sich gut davon abhebt. */
export function colorsOf(scratch: Ctx, picture: CanvasImageSource): Colors {
  const [w, h] = [20, 30];
  scratch.drawImage(picture, 0, 0, w, h);
  const { data } = scratch.getImageData(0, 0, w, h);
  const bins = new Map<number, { n: number; sum: number[] }>();
  for (let i = 0; i < data.length; i += 4) {
    const key = ((data[i] >> 6) << 4) | ((data[i + 1] >> 6) << 2) | (data[i + 2] >> 6);
    const bin = bins.get(key) ?? bins.set(key, { n: 0, sum: [0, 0, 0] }).get(key)!;
    bin.n += 1;
    for (let k = 0; k < 3; k++) bin.sum[k] += data[i + k];
  }
  const found = [...bins.values()].map(({ n, sum }) => ({ n, color: sum.map((v) => v / n) }));
  const vivid = ({ n, color }: { n: number; color: number[] }) => {
    const max = Math.max(...color);
    return n * (0.25 + (max ? (max - Math.min(...color)) / max : 0) * (0.3 + max / 255));
  };
  const main = found.reduce((a, b) => (vivid(b) > vivid(a) ? b : a)).color;
  const apart = (b: { n: number; color: number[] }) => Math.abs(luminance(b.color) - luminance(main)) * b.n ** 0.3;
  return { main: hex(main), accent: hex(found.reduce((a, b) => (apart(b) > apart(a) ? b : a)).color) };
}

export interface Look { item: Item; n: number; colors: Colors; picture?: HTMLImageElement }

/** Womit der Rücken bedruckt ist. */
type Ground = "white" | "black" | "color" | "cover";
const GROUNDS: Ground[] = ["white", "color", "black", "color", "white", "cover", "color", "black"];
const groundOf = (n: number) => GROUNDS[(n >>> 3) % GROUNDS.length];
/** Läuft das Cover über den ganzen Rücken, reicht das kleine Bild nicht, es würde verschwommen. */
export const needsLarge = (n: number) => groundOf(n) === "cover";
const shade = (color: string, by: number) => hex(rgb(color).map((v) => Math.min(255, v * by)));
const lightness = (color: string) => luminance(rgb(color));
const vividness = (color: string) => Math.max(...rgb(color)) - Math.min(...rgb(color));

/** Farbe des Titels: wenn es geht, eine aus dem Cover, die sich gut abhebt. */
function inkOn(ground: Ground, { main, accent }: Colors, n: number): string {
  if (ground === "cover") return "#fbf7f0";
  const pick = (ok: (c: string) => boolean) => [main, accent].filter((c) => ok(c) && vividness(c) > 50).sort((a, b) => vividness(b) - vividness(a))[0];
  if (ground === "white") return pick((c) => lightness(c) < 120) ?? ["#17171b", "#b3151c", "#17171b", "#1c3f94"][(n >>> 9) % 4];
  if (ground === "black") return pick((c) => lightness(c) > 105) ?? ["#f6f3ee", "#f6f3ee", "#e2b33c"][(n >>> 9) % 3];
  const here = lightness(main);
  return Math.abs(lightness(accent) - here) > 125 ? accent : here > 140 ? "#16141a" : "#fbf7f0";
}

/** „DVD“ mit der Scheibe darunter, wie es auf fast jedem Rücken steht; gibt die Höhe zurück. */
function mark(g: Ctx, text: string, x: number, y: number, w: number, color: string): number {
  g.fillStyle = color;
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  const size = w * (text.length > 3 ? 0.27 : 0.4);
  g.font = `italic 800 ${size}px ${face("Montserrat")}`;
  g.fillText(text, x + w / 2, y + size * 0.78, w * 0.86);
  g.beginPath();
  g.ellipse(x + w / 2, y + size * 0.78 + w * 0.11, w * 0.34, w * 0.06, 0, 0, Math.PI * 2);
  g.ellipse(x + w / 2, y + size * 0.78 + w * 0.11, w * 0.08, w * 0.015, 0, 0, Math.PI * 2);
  g.fill("evenodd");
  return size * 0.78 + w * 0.17;
}

/** Zerlegt einen langen Titel in zwei möglichst gleich lange Zeilen. */
function halves(text: string): [string, string] | undefined {
  const cuts = [...text.matchAll(/(?:\s[-–:]\s|:\s|\s)/g)].map((m) => ({ at: m.index, end: m.index + m[0].length, strong: m[0].trim() ? 0.12 : 0 }));
  if (!cuts.length) return undefined;
  const off = (c: (typeof cuts)[number]) => Math.abs(c.at / text.length - 0.5) - c.strong;
  const best = cuts.reduce((a, b) => (off(b) < off(a) ? b : a));
  return [text.slice(0, best.at), text.slice(best.end)];
}

/** Der bedruckte Rücken, wie er in der Hülle steckt. Bilder werden nur verkleinert, nie vergrößert. */
export function paper(g: Ctx, { item, n, colors, picture }: Look, x: number, y: number, w: number, h: number) {
  const ground = groundOf(n);
  const { main } = colors;
  const ink = inkOn(ground, colors, n);
  const plain = ground === "white" || (ground === "color" && lightness(main) > 140) ? "#1a191d" : "#f4f1ec";
  // Breite Schuber sollen nicht riesige Zeichen bekommen.
  const u = Math.min(w, h * 0.13);
  const left = x + (w - u) / 2;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.imageSmoothingQuality = "high";
  if (ground === "color") {
    const f = g.createLinearGradient(0, y, 0, y + h);
    f.addColorStop(0, shade(main, 1.08));
    f.addColorStop(1, shade(main, 0.78));
    g.fillStyle = f;
  } else g.fillStyle = ground === "white" ? ["#e9e8e4", "#dfe0e2", "#eeece6"][(n >>> 7) % 3] : "#0e0e11";
  g.fillRect(x, y, w, h);
  if (ground === "cover" && picture) {
    const k = h / picture.height;
    g.drawImage(picture, x - (picture.width * k - w) / 2, y, picture.width * k, h);
    g.fillStyle = "#0007";
    g.fillRect(x, y, w, h);
  }
  /** Ausschnitt aus dem Cover; `zoom` holt Gesichter heran, soweit das Bild es scharf hergibt. */
  const photo = (top: number, height: number, fx: number, fy: number) => {
    if (!picture) return;
    const zoom = Math.max(1, Math.min(1.7, picture.width / w));
    const sw = picture.width / zoom;
    const sh = Math.min(picture.height, (sw * height) / w);
    g.drawImage(picture, (picture.width - sw) * fx, (picture.height - sh) * fy, sw, sh, x, top, w, height);
  };

  let from = y + u * 0.14;
  let to = y + h - u * 0.12;
  const kind = item.case.mark;
  const headed = kind && (n >>> 6) % 3 !== 0;
  if (headed) from += mark(g, kind, left, from, u, plain) + u * 0.14;
  const layout = (n >>> 11) % 4;
  if (ground !== "cover" && layout !== 3) {
    const height = u * [1.05, 1.3, 1.05][layout];
    photo(from, height, [0.5, 0.35, 0.65][layout], 0.3);
    from += height;
  }
  from += u * 0.2;
  if (kind && !headed) {
    to -= u * 0.52;
    mark(g, kind, left, to, u, plain);
    to -= u * 0.1;
  }
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  // Kleingedrucktes von unten nach oben: Jahr, Qualität, Bewertung
  for (const text of item.facts ?? []) {
    g.fillStyle = plain;
    g.font = `600 ${u * 0.3}px ${face("Barlow")}`;
    g.fillText(text, x + w / 2, to, u * 0.86);
    to -= u * 0.33;
  }
  if (item.rating) {
    g.fillStyle = plain;
    g.font = `700 ${u * 0.34}px ${face("Barlow")}`;
    g.fillText(item.rating, x + w / 2 + u * 0.13, to);
    const [cx, cy] = [x + w / 2 - u * 0.24, to - u * 0.12];
    g.fillStyle = plain === "#1a191d" ? "#c98a00" : "#f0bd2c";
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const [r, a] = [u * (k % 2 ? 0.055 : 0.13), (k * Math.PI) / 5 - Math.PI / 2];
      g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
    }
    g.fill();
    to -= u * 0.4;
  }
  if (layout === 1 && ground !== "cover") {
    const height = u * 0.95;
    photo(to - height, height, 0.5, 0.75);
    to -= height;
  }
  to -= u * 0.16;

  const room = to - from;
  let name = fontFor(item, n);
  const text = item.label ?? item.name;
  const cased = (t: string) => (FONTS[name].caps ? t.toUpperCase() : t);
  let size = Math.min(w * 0.68, h * 0.092) * FONTS[name].size;
  const use = () => void (g.font = `${FONTS[name].weight ?? 400} ${size}px ${face(name)}, 'Noto Sans'`);
  const widest = (lines: string[]) => Math.max(...lines.map((l) => g.measureText(cased(l)).width));
  let lines = [text];
  use();
  let wide = widest(lines);
  if (wide > room * 1.12) {
    // Lange Titel stehen wie auf echten Hüllen in zwei Zeilen.
    const two = halves(text);
    if (two) {
      lines = two;
      size = Math.min(w * 0.41, h * 0.07) * FONTS[name].size;
    } else name = "Barlow";
    use();
    wide = widest(lines);
    if (wide > room * 1.25) {
      name = "Barlow";
      use();
      wide = widest(lines);
    }
  }
  if (wide > room) {
    size = Math.max(size * 0.66, (size * room * 0.985) / wide);
    use();
  }
  lines = lines.map((l) => {
    let shown = cased(l);
    if (g.measureText(shown).width <= room) return shown;
    while (shown.length > 3 && g.measureText(`${shown}…`).width > room) shown = shown.slice(0, -1).trimEnd();
    return `${shown}…`;
  });
  g.translate(x + w / 2, from + room / 2);
  g.rotate(Math.PI / 2);
  g.textBaseline = "middle";
  lines.forEach((line, i) => {
    const at = (lines.length - 1) * size * -0.5 + i * size + size * 0.03;
    // Rotiert zeigt die erste Zeile nach rechts oben, also steht sie auf der rechten Seite.
    if (ground === "cover") {
      // Auf Bildern braucht die Schrift einen Schatten; versetzt gezeichnet ist das viel billiger als weichgezeichnet.
      g.fillStyle = "#000b";
      g.fillText(line, size * 0.05, at + size * 0.05);
    }
    g.fillStyle = ink;
    g.fillText(line, 0, at);
  });
  g.restore();
}

/** Der ganze Rücken mit Kunststoff; `unit`: Bildpunkte je Einheit. */
export function spine(g: Ctx, look: Look, x: number, unit: number) {
  const c = look.item.case;
  const [w, h] = [c.width * unit, c.height * unit];
  // Der Kunststoff steht ringsum etwas über das Papier.
  const edge = Math.max(2, 0.013 * unit);
  g.fillStyle = c.plastic;
  g.fillRect(x, 0, w, h);
  paper(g, look, x + edge, c.band * unit, w - 2 * edge, h - (c.band + c.foot) * unit);
  g.strokeStyle = "#0007";
  g.lineWidth = 1.5;
  g.strokeRect(x + edge, c.band * unit, w - 2 * edge, h - (c.band + c.foot) * unit);
  const f = g.createLinearGradient(x, 0, x + w, 0);
  for (const [at, color] of [[0, "#000a"], [0.03, "#0004"], [0.055, "#ffffff30"], [0.08, "#0000"], [0.92, "#0000"], [0.945, "#ffffff18"], [0.97, "#0004"], [1, "#000b"]] as const) f.addColorStop(at, color);
  g.fillStyle = f;
  g.fillRect(x, 0, w, h);
}

export function front(g: Ctx, { item, colors, picture }: Look) {
  const { width: w, height: h } = g.canvas;
  g.fillStyle = colors.main;
  g.fillRect(0, 0, w, h);
  if (picture) {
    const s = Math.max(w / picture.width, h / picture.height);
    g.imageSmoothingQuality = "high";
    g.drawImage(picture, (w - picture.width * s) / 2, (h - picture.height * s) / 2, picture.width * s, picture.height * s);
  }
  if (item.label || !picture) {
    const f = g.createLinearGradient(0, h * 0.72, 0, h);
    f.addColorStop(0, "#0000");
    f.addColorStop(0.65, "#000d");
    g.fillStyle = f;
    g.fillRect(0, h * 0.72, w, h * 0.28);
    g.fillStyle = "#fff";
    g.font = `${w * 0.093}px ${face("Bebas")}`;
    g.textAlign = "left";
    g.textBaseline = "alphabetic";
    g.fillText((item.label ?? item.name).toUpperCase(), w * 0.058, h * 0.95, w * 0.88);
  }
  // Knick zum Rücken und dunkler Rand, wo das Papier unter der Folie endet
  const f = g.createLinearGradient(0, 0, 30, 0);
  f.addColorStop(0, "#0007");
  f.addColorStop(0.45, "#ffffff30");
  f.addColorStop(1, "#0000");
  g.fillStyle = f;
  g.fillRect(0, 0, 30, h);
  g.strokeStyle = "#0005";
  g.lineWidth = 5;
  g.strokeRect(0, 0, w, h);
}

export function word(g: Ctx, c: Case) {
  g.fillStyle = "#ffffffd8";
  g.font = `italic 700 30px ${face("Montserrat")}`;
  g.letterSpacing = "7px";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(c.word ?? "", g.canvas.width / 2, 24);
}

/** Messingschild am Brett. */
export function plate(g: Ctx, text: string) {
  const f = g.createLinearGradient(0, 4, 0, 44);
  f.addColorStop(0, "#f2d49a");
  f.addColorStop(0.5, "#cfa35c");
  f.addColorStop(1, "#a87a38");
  g.fillStyle = f;
  g.beginPath();
  g.roundRect(4, 4, 88, 40, 5);
  g.fill();
  g.strokeStyle = "#fff6";
  g.lineWidth = 1.5;
  g.stroke();
  g.fillStyle = "#2b1a08";
  g.font = `700 31px ${face("Cinzel")}, 'Noto Sans'`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 48, 26, 80);
}
