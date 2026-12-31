/** Maße des Schranks, dieselben wie in tools/regal/licht.py. */
export const PITCH = 2.74;
export const BOARD = 0.13;
export const FRONT = 0.44;
export const WALL = -1.75;
/** Höhe und Tiefe der Reihe Hüllen, für die das Licht gerechnet ist. */
export const LIT_HEIGHT = 1.9;
export const LIT_DEPTH = 1.32;
/** So weit vom Rand ist das Licht gerechnet, danach bleibt es gleich. */
export const LIT_REACH = 4;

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

/** Bei diesen Konsolen steckt sich das Modul beim Start hinein (dock.ts); so lange dauert das. */
export const DOCKED = ["n64", "snes", "genesis", "mastersystem", "sega32x", "gb", "gbc", "gba", "gamegear", "dos"];
export const DOCK_MS = 1750;

/** So weit steht die Hülle vor, an der man gerade vorbeifährt (Teil des ganzen Weges). */
export const PEEK = 0.27;
/** Auf dem Brett dreht sich eine Hülle erst heraus, wenn die vorige so weit zurück ist. */
export const CLEAR = 0.3;
/** Der Weg einer Hülle vom Brett in die Hand: erst ganz aus der Reihe heraus, dann drehen und zur Seite. */
export const emerge = (p: number) => ({ out: smoother(0.02, 0.7, p), turn: smoother(0.5, 1, p), across: smoother(0.5, 0.96, p) });
/** So weit vor dem Brett dreht sie sich, ohne die Nachbarn zu streifen. */
export const swing = (c: { depth: number; width: number }) => 0.58 + Math.hypot(c.depth, c.width) / 2;
