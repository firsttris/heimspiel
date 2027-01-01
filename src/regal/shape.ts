import type { Item } from "./types";

/** Maße des Schranks, dieselben wie in tools/regal/licht.py. */
export const PITCH = 2.87;
export const BOARD = 0.26;
export const FRONT = 0.44;
export const WALL = -1.75;
/** Der Rahmen aus Holz: so breit, so weit steht er vor, und so breit ist die Fuge zur Zimmerwand. */
export const FRAME = 0.22;
export const PROUD = 0.14;
export const GAP = 0.05;
/** Höhe und Tiefe der Reihe Hüllen, für die das Licht gerechnet ist. */
export const LIT_HEIGHT = 1.9;
export const LIT_DEPTH = 1.32;
/** So weit vom Rand ist das Licht gerechnet, danach bleibt es gleich. */
export const LIT_REACH = 4;
/** In so viele Spalten ist ein Fach geteilt, um zu wissen, wo Hüllen stehen und wie hoch. */
export const COLUMNS = 128;

/** Blickwinkel der Kamera und wie hoch das Bild damit je Einheit Abstand ist. */
export const FOV = 26;
export const SLOPE = 2 * Math.tan((FOV * Math.PI) / 360);

export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const smoother = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
/** Zufall, der für denselben Namen immer gleich ausfällt. */
export const hash = (s: string) => {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
};

/** In diese Geräte wandert beim Start, was in der Hülle steckt (dock.ts); so viele Millisekunden dauert das, mit Klappe oder Schublade länger. */
const every = (ms: number, names: string) => Object.fromEntries(names.split(" ").map((n) => [n, ms]));
export const DOCK_MS: Record<string, number> = {
  ...every(1750, "n64 snes genesis mastersystem sega32x gb gbc gba gamegear dos wii wiiu ps3 psp switch switch2 nds n3ds"),
  ...every(2300, "nes psx saturn dreamcast gc segacd ps2 3do pc bluray uhd dvd"),
};
/** Womit etwas abgespielt wird: Konsolenspiele mit ihrer Konsole, andere Spiele am Rechner, Filme und Serien im passenden Player. */
export function playerOf({ player, case: box }: Pick<Item, "player" | "case">): string | undefined {
  const model = player ? player.model : box.discless ? "pc" : box.mark === "DVD" ? "dvd" : box.mark === "4K" ? "uhd" : "bluray";
  return model && DOCK_MS[model] ? model : undefined;
}

/** So weit kippt die Hülle beim Blättern nach vorn (etwa 10°), und so weit rutscht sie dabei unten vor. */
export const TIP = 0.175;
export const PROUDER = 0.1;
/** Ab hier wandert sie auf dem Weg in die Hand auch zur Seite; auf dem Brett wartet sie hier, bis Platz ist. */
export const PEEK = 0.27;
/** Auf dem Brett dreht sich eine Hülle erst heraus, wenn die vorige so weit zurück ist. */
export const CLEAR = 0.3;
/** Der Weg einer Hülle vom Brett in die Hand: erst ganz aus der Reihe heraus, dann drehen und zur Seite. */
export const emerge = (p: number) => ({ out: smoother(0.02, 0.7, p), turn: smoother(0.5, 1, p), across: smoother(0.5, 0.96, p) });
/** So weit vor dem Brett dreht sie sich, ohne die Nachbarn zu streifen. */
export const swing = (c: { depth: number; width: number }) => 0.58 + Math.hypot(c.depth, c.width) / 2;
