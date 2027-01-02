// Was auf den Hüllen gedruckt ist: Rücken, Cover und die Farben dazu.
import type { Case, Item, Page } from "./types";

export type Ctx = CanvasRenderingContext2D;
/** Große Cover sind schon verkleinert. */
export type Picture = HTMLImageElement | ImageBitmap;
export interface Colors {
  main: string;
  accent: string;
}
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
  Action: "Anton",
  Drama: "Playfair",
  Komödie: "Montserrat",
  Abenteuer: "Cinzel",
  Thriller: "Oswald",
  "Science Fiction": "Orbitron",
  Krimi: "Elite",
  Horror: "Bebas",
  Animation: "Fredoka",
  Fantasy: "Cinzel",
  Liebesfilm: "Playfair",
  Mystery: "Elite",
  Kriegsfilm: "Bebas",
  Familie: "Fredoka",
  Historie: "Cinzel",
  Western: "Elite",
  Musik: "Barlow",
  Dokumentarfilm: "Barlow",
};
export const fontFor = (item: Item, n: number) => GENRES[item.genre ?? ""] ?? NAMES[n % NAMES.length];
/** Eigene Namen, damit sie sich nicht mit Schriften von Steam überschneiden. */
const face = (name: string) => `Regal${name}`;
export const loadFonts = (view: Window & typeof globalThis, base: string) => Promise.all(NAMES.map(async (n) => view.document.fonts.add(await new view.FontFace(face(n), `url(${base}/${FONTS[n].file}.woff2)`).load())));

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

export interface Look {
  item: Item;
  n: number;
  colors: Colors;
  picture?: Picture;
}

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
function mark(g: Ctx, { mark: text = "", discless }: Case, x: number, y: number, w: number, color: string): number {
  g.fillStyle = color;
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  const size = w * (text.length > 3 ? 0.27 : 0.4);
  g.font = `italic 800 ${size}px ${face("Montserrat")}`;
  g.fillText(text, x + w / 2, y + size * 0.78, w * 0.86);
  if (discless) return size * 0.78 + w * 0.06;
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

/** Maße des Felds in Einheiten: auf jeder Hülle gleich groß und gleich hoch über dem Brett, auch auf der schmalsten. */
const STAMP = { width: 0.108, score: 0.094, year: 0.058, above: 0.085 };
/** Das Feld unten auf dem Rücken, gedruckt wie eine Altersfreigabe: groß die Bewertung, darunter das Jahr. Gibt zurück, wo darüber Platz ist. */
function stamp(g: Ctx, { rating, year, case: c }: Item, middle: number, end: number, h: number, ink: string, plain: string): number {
  const unit = h / (c.height - c.band - c.foot);
  const bottom = end - (STAMP.above - c.foot) * unit;
  if (!rating && !year) return bottom;
  const w = STAMP.width * unit;
  const [score, years] = [rating ? STAMP.score * unit : 0, year ? STAMP.year * unit : 0];
  const [left, top] = [middle - w / 2, bottom - score - years];
  const line = Math.max(1, 0.0045 * unit);
  g.save();
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  g.beginPath();
  g.roundRect(left, top, w, score + years, 0.01 * unit);
  g.save();
  g.clip();
  if (rating) {
    g.fillStyle = ink;
    g.fillRect(left, top, w, score);
    g.fillStyle = lightness(ink) > 125 ? "#141317" : "#fbf7f0";
    // Versalhöhe von Bebas Neue: 0,7 der Schriftgröße
    const size = score * 1.02;
    g.font = `${size}px ${face("Bebas")}`;
    g.fillText(rating, middle, top + score / 2 + size * 0.35, w * 0.84);
  }
  g.restore();
  if (year) {
    const size = years * 0.86;
    g.fillStyle = plain;
    g.font = `600 ${size}px ${face("Barlow")}`;
    g.fillText(year, middle, top + score + years / 2 + size * 0.34, w * 0.84);
  }
  g.strokeStyle = rating ? ink : plain;
  g.lineWidth = line;
  g.stroke();
  g.restore();
  return top - 0.035 * unit;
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
  const kind = item.case.mark;
  if (kind) from += mark(g, item.case, left, from, u, plain) + u * 0.14;
  const layout = (n >>> 11) % 4;
  if (ground !== "cover" && layout !== 3) {
    const height = u * [1.05, 1.3, 1.05][layout];
    photo(from, height, [0.5, 0.35, 0.65][layout], 0.3);
    from += height;
  }
  from += u * 0.2;
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  let to = stamp(g, item, x + w / 2, y + h, h, ink, plain);
  for (const text of item.facts ?? []) {
    g.fillStyle = plain;
    g.font = `600 ${u * 0.28}px ${face("Barlow")}`;
    g.fillText(text, x + w / 2, to, u * 0.86);
    to -= u * 0.31;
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
  const edge = c.card ? 0 : Math.max(2, 0.013 * unit);
  g.fillStyle = c.plastic;
  g.fillRect(x, 0, w, h);
  paper(g, look, x + edge, c.band * unit, w - 2 * edge, h - (c.band + c.foot) * unit);
  g.strokeStyle = "#0007";
  g.lineWidth = 1.5;
  g.strokeRect(x + edge, c.band * unit, w - 2 * edge, h - (c.band + c.foot) * unit);
  const f = g.createLinearGradient(x, 0, x + w, 0);
  for (const [at, color] of [
    [0, "#000a"],
    [0.03, "#0004"],
    [0.055, "#ffffff30"],
    [0.08, "#0000"],
    [0.92, "#0000"],
    [0.945, "#ffffff18"],
    [0.97, "#0004"],
    [1, "#000b"],
  ] as const)
    f.addColorStop(at, color);
  g.fillStyle = f;
  g.fillRect(x, 0, w, h);
}

/** Um so viel darf das Seitenverhältnis eines Covers abweichen, bevor es nicht mehr beschnitten wird. */
const MISFIT = 1.3;
export function front(g: Ctx, { item, colors, picture }: Look) {
  const { width: w, height: h } = g.canvas;
  g.fillStyle = colors.main;
  g.fillRect(0, 0, w, h);
  if (picture) {
    const [wide, high] = [w / picture.width, h / picture.height];
    const draw = (s: number) => g.drawImage(picture, (w - picture.width * s) / 2, (h - picture.height * s) / 2, picture.width * s, picture.height * s);
    g.imageSmoothingQuality = "high";
    draw(Math.max(wide, high));
    if (Math.max(wide, high) > Math.min(wide, high) * MISFIT) {
      // Passt das Bild gar nicht auf die Hülle, steht es ganz auf einem abgedunkelten Ausschnitt.
      g.fillStyle = "#000b";
      g.fillRect(0, 0, w, h);
      draw(Math.min(wide, high));
    }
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

export const PLATE_FONT = `700 31px ${face("Cinzel")}, 'Noto Sans'`;
/** Messingschild am Brett. `k`: so viel feiner als für die kleinen Buchstabenschilder. */
export function plate(g: Ctx, text: string, k = 1) {
  const w = g.canvas.width / k;
  g.scale(k, k);
  const f = g.createLinearGradient(0, 4, 0, 44);
  f.addColorStop(0, "#f2d49a");
  f.addColorStop(0.5, "#cfa35c");
  f.addColorStop(1, "#a87a38");
  g.fillStyle = f;
  g.beginPath();
  g.roundRect(4, 4, w - 8, 40, 5);
  g.fill();
  g.strokeStyle = "#fff6";
  g.lineWidth = 1.5;
  g.stroke();
  g.fillStyle = "#2b1a08";
  g.font = PLATE_FONT;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, w / 2, 26, w - 16);
}

/** Gerechnetes Licht und Glanz auf einem Kunststoff beliebiger Farbe, siehe tools/regal/schale.py. `round`: Die Mitte mit der runden Mulde bleibt unverzerrt, nur oben und unten wird gestreckt. */
export function molded(g: Ctx, color: string, lit: Picture, gloss: Picture, round = false) {
  const { width: w, height: h } = g.canvas;
  const lay = (p: Picture) => {
    const [across, strip, room] = [p.width, (p.height - p.width) / 2, (h - w) / 2];
    if (!round || strip < 1 || room < 1) return g.drawImage(p, 0, 0, w, h);
    g.drawImage(p, 0, 0, across, strip, 0, 0, w, room);
    g.drawImage(p, 0, strip, across, across, 0, room, w, w);
    g.drawImage(p, 0, strip + across, across, strip, 0, room + w, w, room);
  };
  g.clearRect(0, 0, w, h);
  lay(lit);
  g.globalCompositeOperation = "multiply";
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = "lighter";
  lay(gloss);
  // Multiplizieren füllt auch, was leer war.
  g.globalCompositeOperation = "destination-in";
  g.drawImage(lit, 0, 0, w, h);
  g.globalCompositeOperation = "source-over";
}

/** Eine Spielkarte mit Aufkleber; dessen Feld ist im gerechneten Bild vertieft. */
export function gameCard(g: Ctx, lit: Picture, gloss: Picture, picture?: Picture) {
  const { width: w, height: h } = g.canvas;
  g.globalCompositeOperation = "source-over";
  g.fillStyle = "#34353a";
  g.fillRect(0, 0, w, h);
  const [x, y, wide, high] = [w * 0.068, h * 0.046, w * 0.864, h * 0.747];
  g.save();
  g.beginPath();
  g.roundRect(x, y, wide, high, w * 0.035);
  g.clip();
  g.fillStyle = "#8b8d94";
  g.fillRect(x, y, wide, high);
  if (picture) {
    const s = Math.max(wide / picture.width, high / picture.height);
    g.imageSmoothingQuality = "high";
    g.drawImage(picture, x + (wide - picture.width * s) / 2, y + (high - picture.height * s) * 0.2, picture.width * s, picture.height * s);
  }
  g.restore();
  g.globalCompositeOperation = "multiply";
  g.drawImage(lit, 0, 0, w, h);
  g.globalCompositeOperation = "lighter";
  g.drawImage(gloss, 0, 0, w, h);
  g.globalCompositeOperation = "destination-in";
  g.drawImage(lit, 0, 0, w, h);
  g.globalCompositeOperation = "source-over";
}

/** Der Aufkleber eines Moduls: das Cover, auf einer Diskette nur ein schmaler Streifen davon über dem Titel. */
export function sticker(g: Ctx, kind: string, title: string, picture?: Picture) {
  const { width: w, height: h } = g.canvas;
  const disk = kind === "dos";
  const high = disk ? h * 0.42 : h;
  g.save();
  g.clearRect(0, 0, w, h);
  g.beginPath();
  g.roundRect(0, 0, w, h, w * 0.025);
  g.clip();
  g.fillStyle = disk ? "#efece4" : "#2b2b31";
  g.fillRect(0, 0, w, h);
  if (picture) {
    const s = Math.max(w / picture.width, high / picture.height);
    g.save();
    g.beginPath();
    g.rect(0, 0, w, high);
    g.clip();
    g.imageSmoothingQuality = "high";
    g.drawImage(picture, (w - picture.width * s) / 2, (high - picture.height * s) * 0.24, picture.width * s, picture.height * s);
    g.restore();
  }
  if (disk) {
    g.fillStyle = "#1f4f9c";
    g.fillRect(0, high, w, h * 0.02);
    g.fillStyle = "#1d1c1a";
    g.textAlign = "center";
    g.textBaseline = "middle";
    let size = 120;
    do g.font = `${(size -= 4)}px ${face("Bebas")}, 'Noto Sans'`;
    while (size > 50 && g.measureText(title.toUpperCase()).width > w * 0.88);
    g.fillText(title.toUpperCase(), w / 2, h * 0.63, w * 0.88);
    g.font = `600 44px ${face("Barlow")}`;
    g.fillStyle = "#6b665d";
    g.fillText("DISK 1  ·  MS-DOS  ·  1.44 MB", w / 2, h * 0.84);
  }
  g.restore();
}

/** Halbmesser auf der Scheibe, vom ganzen: Loch, Beginn des Spiegelrings und des Drucks. */
export const HOLE = 0.128;
const MIRROR = 0.298;
export const PRINT = 0.386;
/** Der Glanz der Scheibe bleibt stehen, wenn sie sich dreht; außer dem Spiegelring lässt er durchsehen. */
export function glare(g: Ctx, picture: Picture) {
  const { width: w } = g.canvas;
  g.drawImage(picture, 0, 0, w, w);
  const image = g.getImageData(0, 0, w, w);
  const d = image.data;
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const r = Math.hypot(x + 0.5 - w / 2, y + 0.5 - w / 2) / (w / 2);
      const v = d[i] / 255;
      if (r < HOLE || !d[i + 3]) d[i + 3] = 0;
      else if (r < MIRROR) d[i + 3] = 255 * Math.min(1, 0.42 + Math.max(0, v - 0.24) * 1.6);
      else if (r < PRINT) {
        // Ein Hauch Regenbogen, wie ihn jede Scheibe zeigt.
        const a = Math.atan2(y - w / 2, x - w / 2) * 3;
        for (let k = 0; k < 3; k++) d[i + k] *= 0.88 + 0.1 * Math.cos(a + (k * Math.PI * 2) / 3);
        d[i + 3] = 255;
      } else if (r < 0.978) {
        d[i + 3] = 255 * Math.max(0, Math.min(0.75, (v - 0.17) * 0.95));
        d[i] = d[i + 1] = d[i + 2] = 255;
      } else d[i + 3] *= 0.8;
    }
  }
  g.putImageData(image, 0, 0);
}

/** Die bedruckte Seite der Scheibe. */
export function disc(g: Ctx, item: Item, picture?: Picture) {
  const { width: w } = g.canvas;
  const m = w / 2;
  g.fillStyle = "#24242a";
  g.fillRect(0, 0, w, w);
  if (picture) {
    const s = Math.max(w / picture.width, w / picture.height);
    g.imageSmoothingQuality = "high";
    g.drawImage(picture, (w - picture.width * s) / 2, (w - picture.height * s) * 0.25, picture.width * s, picture.height * s);
  }
  const f = g.createLinearGradient(0, w * 0.6, 0, w);
  f.addColorStop(0, "#0000");
  f.addColorStop(0.5, "#000c");
  g.fillStyle = f;
  g.fillRect(0, w * 0.6, w, w * 0.4);
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  const name = (item.label ?? item.name).toUpperCase();
  g.font = `${w * 0.085}px ${face("Bebas")}`;
  const two = g.measureText(name).width > w * 0.52 ? halves(name) : undefined;
  if (two) {
    // Unten wird die Scheibe schmal.
    g.font = `${w * 0.062}px ${face("Bebas")}`;
    g.fillText(two[0], m, w * 0.795, w * 0.62);
    g.fillText(two[1], m, w * 0.855, w * 0.5);
  } else g.fillText(name, m, w * 0.85, w * 0.52);
  if (item.case.mark) mark(g, item.case, m - w * 0.05, w * 0.875, w * 0.1, "#fff");
}

/** Fasern und Körnung, damit das Papier nicht wie ein Bildschirm aussieht. */
export function grain(g: Ctx) {
  const { width: w, height: h } = g.canvas;
  const image = g.createImageData(w, h);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = Math.random();
    image.data[i] = image.data[i + 1] = image.data[i + 2] = v > 0.5 ? 255 : 60;
    image.data[i + 3] = Math.abs(v - 0.5) * 26;
  }
  g.putImageData(image, 0, 0);
  g.lineWidth = 0.8;
  for (let k = 0; k < 90; k++) {
    const [x, y, a] = [Math.random() * w, Math.random() * h, Math.random() * 7];
    g.strokeStyle = k % 2 ? "#6b523014" : "#ffffff24";
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9, x + Math.cos(a + 0.6) * 20, y + Math.sin(a + 0.6) * 20);
    g.stroke();
  }
}

/** So viele Folgen passen lesbar auf eine Seite. */
const LINES = 10;
/** Das Heft: die Folgen, die gewählte mit Textmarker angestrichen, oder die Beschreibung. */
export function booklet(g: Ctx, { title, label, lines, at, text, facts }: Page, fibers: HTMLCanvasElement, relief?: [Picture, Picture], picture?: Picture) {
  const { width: w, height: h } = g.canvas;
  const sheen = "#f3eee4";
  g.globalCompositeOperation = "source-over";
  g.fillStyle = sheen;
  g.fillRect(0, 0, w, h);
  const [left, right] = [w * 0.125, w * 0.94];
  // Oben ein Streifen aus dem Szenenbild, darauf der Titel
  const large = !lines.length && !text;
  const strip = large ? h - 60 - (facts?.length ?? 0) * BIG_ROW : Math.min(330, Math.round(h * 0.24));
  g.fillStyle = "#23211f";
  g.fillRect(0, 0, w, strip);
  if (picture) {
    const k = Math.max(w / picture.width, strip / picture.height);
    g.imageSmoothingQuality = "high";
    g.drawImage(picture, 0, (strip - picture.height * k) * 0.22, picture.width * k, picture.height * k);
    g.save();
    // Das Bild ist höher als der Streifen, den Rest deckt wieder Papier.
    g.fillStyle = sheen;
    g.fillRect(0, strip, w, h - strip);
    g.restore();
  }
  const dark = g.createLinearGradient(0, 0, 0, strip);
  dark.addColorStop(0, "#0000");
  dark.addColorStop(0.35, "#0002");
  dark.addColorStop(1, "#000d");
  g.fillStyle = dark;
  g.fillRect(0, 0, w, strip);
  g.textBaseline = "alphabetic";
  g.textAlign = "left";
  g.fillStyle = "#fff";
  let size = 116;
  do g.font = `${(size -= 4)}px ${face("Bebas")}, 'Noto Sans'`;
  while (size > 60 && g.measureText(title.toUpperCase()).width > right - left);
  g.fillText(title.toUpperCase(), left, strip - 88, right - left);
  g.fillStyle = "#ffb27a";
  g.font = `600 54px ${face("Barlow")}`;
  g.fillText([label, lines.length && `${lines.length} ${lines.length === 1 ? "Folge" : "Folgen"}`].filter(Boolean).join("  ·  "), left, strip - 28, right - left);

  const top = strip + 26;
  const row = (h - top - 60) / LINES;
  const from = Math.max(0, Math.min(lines.length - LINES, at - Math.floor(LINES / 2)));
  const type = Math.min(66, row * 0.62);
  const cut = cutter(g);
  if (large) details(g, facts ?? [], left, right, strip + 30, cut);
  else if (!lines.length) prose(g, text ?? "", facts ?? [], left, right, strip + 40, h - 70, cut);
  lines.slice(from, from + LINES).forEach((line, k) => {
    const y = top + row * (k + 0.5);
    const on = from + k === at;
    g.font = `${on ? 700 : 600} ${type}px ${face("Barlow")}, 'Noto Sans'`;
    const base = y + type * 0.34;
    g.fillStyle = on ? "#1d1a18" : "#8d8377";
    g.textAlign = "right";
    g.fillText(line.n, left + 62, base);
    g.textAlign = "left";
    g.fillStyle = on ? "#120f0d" : line.seen ? "#8d8377" : "#2a2623";
    g.fillText(cut(line.text, right - left - 92 - 80), left + 92, base);
    if (line.seen || line.part) {
      g.strokeStyle = on ? "#120f0d" : "#8d8377";
      g.lineWidth = 8;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.beginPath();
      const x = right - 52;
      if (line.seen) {
        g.moveTo(x, y);
        g.lineTo(x + 16, y + 17);
        g.lineTo(x + 46, y - 20);
      } else {
        // Angefangen: ein Kreis, so weit gezogen, wie geschaut ist.
        g.arc(x + 24, y, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.06, line.part!));
      }
      g.stroke();
    }
  });
  if (lines[at]) marker(g, left - 20, right + 18, top + row * (at - from + 0.5), row * 0.8, at);
  g.fillStyle = "#8d8377";
  const arrow = (y: number, dir: number) => {
    g.beginPath();
    g.moveTo(w / 2 - 20, y);
    g.lineTo(w / 2 + 20, y);
    g.lineTo(w / 2, y + 18 * dir);
    g.fill();
  };
  if (from > 0) arrow(strip + 24, -1);
  if (from + LINES < lines.length) arrow(h - 44, 1);
  g.fillStyle = g.createPattern(fibers, "repeat")!;
  g.fillRect(0, 0, w, h);
  // Wölbung, Kanten und Schatten der Klammern sind gerechnet; sie liegen über allem, was gedruckt ist.
  if (!relief) return;
  g.globalCompositeOperation = "multiply";
  g.drawImage(relief[0], 0, 0, w, h);
  g.globalCompositeOperation = "lighter";
  // Ganz aufgetragen würde der Glanz die Schrift grau machen.
  g.globalAlpha = 0.55;
  g.drawImage(relief[1], 0, 0, w, h);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "destination-in";
  g.drawImage(relief[0], 0, 0, w, h);
  g.globalCompositeOperation = "source-over";
}

/** Kürzt, was nicht in die Zeile passt. */
const cutter = (g: Ctx) => (text: string, room: number) => {
  if (g.measureText(text).width <= room) return text;
  let end = text.length;
  while (end > 1 && g.measureText(`${text.slice(0, end)} …`).width > room) end--;
  return `${text.slice(0, end).trimEnd()} …`;
};

/** Die Rückseite einer Pappschachtel: Szenenbilder, groß die Beschreibung, unten die Angaben. Tausend Bildpunkte sind eine Einheit. */
export function rear(g: Ctx, { item, n, colors }: Look, { title, text = "", facts = [] }: Page, shots: Picture[], fibers: HTMLCanvasElement) {
  const { width: w, height: h } = g.canvas;
  const cut = cutter(g);
  // Die Farbe der Schachtel: helle bleiben hell und bekommen dunkle Schrift, abgedunkelt würde aus Gelb Schlammgrün.
  const light = lightness(colors.main);
  const bright = light > 125;
  const deep = shade(colors.main, bright ? 1 : Math.min(1, 62 / Math.max(1, light)));
  const ink = bright ? "#1a191d" : "#fbf7f0";
  const f = g.createLinearGradient(0, 0, w * 0.3, h);
  f.addColorStop(0, shade(deep, bright ? 1.04 : 1.12));
  f.addColorStop(1, shade(deep, bright ? 0.86 : 0.62));
  g.fillStyle = f;
  g.fillRect(0, 0, w, h);
  const [edge, gap] = [72, 30];
  const [left, right] = [edge, w - edge];

  // Kopf: der Titel in der Schrift des Rückens, rechts das Zeichen der Konsole
  g.textBaseline = "alphabetic";
  g.fillStyle = ink;
  g.textAlign = "right";
  g.font = `italic 800 46px ${face("Montserrat")}`;
  const sign = item.case.mark ?? "";
  g.fillText(sign, right, 128);
  const room = right - left - (sign ? g.measureText(sign).width + 50 : 0);
  const name = fontFor(item, n);
  const head = FONTS[name].caps ? title.toUpperCase() : title;
  let size = 104 * FONTS[name].size;
  const use = () => void (g.font = `${FONTS[name].weight ?? 400} ${size}px ${face(name)}, 'Noto Sans'`);
  use();
  while (size > 52 && g.measureText(head).width > room) {
    size -= 3;
    use();
  }
  g.textAlign = "left";
  g.fillText(cut(head, room), left, 130);
  g.fillStyle = `${ink}4d`;
  g.fillRect(left, 168, right - left, 4);

  // Fuß: die Angaben nebeneinander
  const top = 168 + 4 + 40;
  let bottom = h - edge;
  if (facts.length) {
    const column = (right - left) / facts.length;
    facts.forEach(([label, value], i) => {
      const x = left + column * i;
      g.fillStyle = `${ink}a6`;
      g.font = `600 36px ${face("Barlow")}, 'Noto Sans'`;
      g.fillText(label, x, bottom - 52);
      g.fillStyle = ink;
      g.font = `700 44px ${face("Barlow")}, 'Noto Sans'`;
      g.fillText(cut(value, column - 24), x, bottom);
    });
    bottom -= 116;
    g.fillStyle = `${ink}4d`;
    g.fillRect(left, bottom, right - left, 4);
    bottom -= 34;
  }

  /** Ein Szenenbild mit weißem Rand, wie aufgedruckt. */
  const photo = (p: Picture, x: number, y: number, wide: number, high: number) => {
    const k = Math.max(wide / p.width, high / p.height);
    g.save();
    g.fillStyle = "#f4f1ec";
    g.fillRect(x, y, wide, high);
    g.beginPath();
    g.rect(x + 7, y + 7, wide - 14, high - 14);
    g.clip();
    g.imageSmoothingQuality = "high";
    g.drawImage(p, x + (wide - p.width * k) / 2, y + (high - p.height * k) / 2, p.width * k, p.height * k);
    g.restore();
  };
  const two = shots.slice(0, 2);
  let [from, start] = [left, top];
  if (two.length && w > h) {
    // Querformat: Bilder links untereinander, der Text daneben
    const high = Math.min((bottom - top - gap) / 2, 400);
    const wide = (high * 4) / 3;
    two.forEach((p, i) => photo(p, left, top + i * (high + gap), wide, high));
    from += wide + 48;
  } else if (two.length) {
    const wide = (right - left - gap) / 2;
    const high = wide * 0.75;
    two.forEach((p, i) => photo(p, left + i * (wide + gap), top, wide, high));
    start += high + 44;
  }
  prose(g, text, [], from, right, start, bottom, cut, ink, 78);

  g.fillStyle = g.createPattern(fibers, "repeat")!;
  g.fillRect(0, 0, w, h);
}

const BIG_ROW = 124;
/** Nur Angaben, groß untereinander. */
function details(g: Ctx, facts: [string, string][], left: number, right: number, top: number, cut: (text: string, room: number) => string) {
  facts.forEach(([name, value], i) => {
    const y = top + i * BIG_ROW;
    g.textAlign = "left";
    g.fillStyle = "#8d8377";
    g.font = `600 38px ${face("Barlow")}, 'Noto Sans'`;
    g.fillText(name, left, y + 36);
    g.fillStyle = "#2a2623";
    g.font = `700 56px ${face("Barlow")}, 'Noto Sans'`;
    g.fillText(cut(value, right - left), left, y + 90);
    if (!i) return;
    g.fillStyle = "#8d837750";
    g.fillRect(left, y - 8, right - left, 3);
  });
}

/** Langer Text, so groß es geht, und unten die Angaben. */
function prose(g: Ctx, text: string, facts: [string, string][], left: number, right: number, top: number, bottom: number, cut: (text: string, room: number) => string, ink = "#2a2623", most = 60) {
  const ROW = 58;
  const floor = bottom - facts.length * ROW - (facts.length ? 34 : 0);
  const wrap = (size: number) => {
    g.font = `600 ${size}px ${face("Barlow")}, 'Noto Sans'`;
    const rows: string[] = [];
    for (const part of text.split(/\n+/).filter(Boolean)) {
      let row = "";
      for (const word of part.split(/\s+/)) {
        if (row && g.measureText(`${row} ${word}`).width > right - left) {
          rows.push(row);
          row = word;
        } else row = row ? `${row} ${word}` : word;
      }
      rows.push(row, "");
    }
    return rows.slice(0, -1);
  };
  const lead = 1.24;
  let size = most;
  let rows = wrap(size);
  while (size > 46 && rows.length * size * lead > floor - top) rows = wrap((size -= 2));
  const fits = Math.max(1, Math.floor((floor - top) / (size * lead)));
  if (rows.length > fits) {
    rows = rows.slice(0, fits);
    while (rows.length && !rows[rows.length - 1]) rows.pop();
    rows.push(cut(`${rows.pop()}${"\u2007".repeat(40)}`, right - left).replace(/[\u2007\s.,;:]+…$/, " …"));
  }
  g.textAlign = "left";
  g.fillStyle = ink;
  rows.forEach((row, i) => g.fillText(row, left, top + size * (0.9 + i * lead)));
  if (!facts.length) return;
  g.fillStyle = "#8d837780";
  g.fillRect(left, floor + 14, right - left, 3);
  facts.forEach(([name, value], i) => {
    const y = floor + 34 + ROW * (i + 0.72);
    g.fillStyle = "#8d8377";
    g.font = `600 42px ${face("Barlow")}, 'Noto Sans'`;
    g.fillText(name, left, y);
    g.fillStyle = "#2a2623";
    g.font = `700 42px ${face("Barlow")}, 'Noto Sans'`;
    g.fillText(cut(value, right - left - 230), left + 230, y);
  });
}

/** Ein Strich mit dem Textmarker: ein paar Bahnen, die nicht ganz gleich lang und nicht ganz gleich satt sind. */
function marker(g: Ctx, from: number, to: number, y: number, height: number, n: number) {
  const some = (k: number) => {
    const v = Math.sin((n + 1) * 91.7 + k * 47.3) * 9301;
    return v - Math.floor(v);
  };
  g.save();
  g.globalCompositeOperation = "multiply";
  g.lineCap = "butt";
  const lanes = 9;
  const tilt = (some(1) - 0.5) * 7;
  g.fillStyle = "#ffb45c";
  g.beginPath();
  g.moveTo(from + some(2) * 10, y - height / 2 - tilt);
  g.lineTo(to - some(3) * 16, y - height / 2 + tilt);
  g.quadraticCurveTo(to + 8, y, to - some(4) * 16, y + height / 2 + tilt);
  g.lineTo(from + some(5) * 10, y + height / 2 - tilt);
  g.quadraticCurveTo(from - 7, y, from + some(2) * 10, y - height / 2 - tilt);
  g.fill();
  for (let k = 0; k < lanes; k++) {
    const at = y - height / 2 + (height * (k + 0.5)) / lanes;
    g.strokeStyle = `rgba(255, 150, 50, ${0.1 + some(10 + k) * 0.22})`;
    g.lineWidth = (height / lanes) * (0.6 + some(30 + k) * 0.5);
    g.beginPath();
    g.moveTo(from + some(50 + k) * 14, at - tilt);
    g.lineTo(to - some(70 + k) * 22, at + tilt);
    g.stroke();
  }
  // Wo der Stift ansetzt und absetzt, läuft mehr Farbe aus.
  for (const x of [from + 9, to - 17]) {
    const f = g.createLinearGradient(x - 12, 0, x + 12, 0);
    f.addColorStop(0, "#ff963200");
    f.addColorStop(0.5, "#ff963255");
    f.addColorStop(1, "#ff963200");
    g.fillStyle = f;
    g.fillRect(x - 12, y - height * 0.46, 24, height * 0.92);
  }
  g.restore();
}
