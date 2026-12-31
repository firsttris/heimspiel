// Welche Hülle ein Titel bekommt. Wie im echten Regal stehen verschiedene nebeneinander.
import { hash } from "./regal/shape";
import type { Source } from "./laufzeit";
import type { Case, Item } from "./regal/types";

const DVD: Case = { plastic: "#17171a", mark: "DVD", height: 1.9, depth: 1.32, width: 0.2, band: 0.035, foot: 0.035 };
const BLURAY: Case = { plastic: "#153f88", mark: "BLU-RAY", word: "BLU-RAY", height: 1.76, depth: 1.19, width: 0.19, band: 0.1, foot: 0.03 };
/** Die meisten DVD-Hüllen sind schwarz, manche grau und durchscheinend, wenige weiß, rot oder orange. */
const PLASTICS = ["#17171a", "#17171a", "#17171a", "#17171a", "#17171a", "#8b9096", "#8b9096", "#8b9096", "#cfcfcc", "#a8161c", "#d9601a"];

/** Filme: ältere meist auf DVD, neuere meist auf Blu-ray, Ultra HD immer in Schwarz. */
export function filmCase(name: string, year?: number | null, quality?: string): Case {
  const n = hash(name);
  const width = 0.19 + ((n >>> 4) % 4) * 0.011;
  if (quality === "4K") return { ...BLURAY, plastic: "#141416", mark: "4K", word: "ULTRA HD", width };
  const modern = (n >>> 8) % 10 < ((year ?? 0) >= 2007 ? 7 : 2);
  return modern ? { ...BLURAY, width } : { ...DVD, plastic: PLASTICS[(n >>> 12) % PLASTICS.length], width };
}
/** Serien: ein Schuber, umso dicker, je mehr Staffeln darin stecken; neuere öfter auf Blu-ray. */
export function seriesCase(name: string, seasons: number, year?: number | null): Case {
  const n = hash(name);
  const width = Math.min(0.62, 0.25 + seasons * 0.04);
  return (n >>> 8) % 10 < ((year ?? 0) >= 2010 ? 4 : 1) ? { ...BLURAY, width } : { ...DVD, plastic: PLASTICS[(n >>> 12) % PLASTICS.length], width };
}
/** Eine einzelne Staffel, passend zum Schuber. */
export const seasonCase = (name: string, year?: number | null): Case => ({ ...seriesCase(name, 1, year), width: 0.3 });

/** Was im Regal steht, ohne das, was sich aus dem Titel selbst ergibt. */
export type Shelved = Omit<Item, "id" | "name" | "group" | "small" | "large"> & Partial<Pick<Item, "small" | "large">>;

/** Spiele: je Store eine eigene Farbe, der Name steht oben auf der Hülle wie bei Konsolenspielen. */
const GAME = { height: 1.84, depth: 1.19, band: 0.1, foot: 0.03, discless: true };
const GAMES: Record<Source | "steam", Pick<Case, "plastic" | "mark" | "word">> = {
  steam: { plastic: "#1c3550", mark: "STEAM", word: "STEAM" },
  epic: { plastic: "#1b1b1e", mark: "EPIC", word: "EPIC GAMES" },
  gog: { plastic: "#55267f", mark: "GOG", word: "GOG.COM" },
  amazon: { plastic: "#cf6414", mark: "AMAZON", word: "AMAZON GAMES" },
  local: { plastic: "#7d8389", mark: "PC", word: "PC" },
};
export const gameCase = (name: string, from: Source | "steam"): Case => ({ ...GAME, ...GAMES[from], width: 0.19 + ((hash(name) >>> 4) % 4) * 0.011 });

/** Hüllen der Konsolen; die Tiefe folgt aus der Form der Cover. Kleine sind etwas größer als in echt, damit man sie lesen kann. */
const KEEP = { band: 0.1, foot: 0.03 };
const JEWEL = { height: 1.52, width: 0.15, band: 0.025, foot: 0.025 };
const CARD = { plastic: "#191715", card: true, holds: "module" as const, band: 0, foot: 0, side: 0.004 };
const MODULE = { holds: "module" as const, width: 0.17, band: 0.2, foot: 0.1, side: 0.11 };
const ARCADE = { ...KEEP, plastic: "#1a1a1d", mark: "ARCADE", word: "ARCADE", height: 1.84, width: 0.19 };
const CONSOLES: Record<string, Omit<Case, "depth">> = {
  arcade: ARCADE, consolearcade: ARCADE, fba: ARCADE, fbneo: ARCADE, mame: ARCADE,
  ps3: { ...KEEP, plastic: "#aab1b9", mark: "PS3", word: "PLAYSTATION 3", height: 1.72, width: 0.17 },
  psx: { ...JEWEL, plastic: "#1b1b1e", mark: "PS1" },
  ps2: { ...KEEP, band: 0.035, plastic: "#121a3a", mark: "PS2", height: 1.9, width: 0.17 },
  psp: { ...KEEP, plastic: "#c3c7cb", mark: "PSP", word: "PSP", height: 1.75, width: 0.17 },
  psvita: { ...KEEP, holds: "card", plastic: "#1c62ad", mark: "VITA", word: "PS VITA", height: 1.5, width: 0.16 },
  switch: { ...KEEP, holds: "card", band: 0.04, plastic: "#c4c8cc", mark: "SWITCH", height: 1.7, width: 0.14 },
  switch2: { ...KEEP, holds: "card", band: 0.04, plastic: "#c3131d", mark: "SWITCH 2", height: 1.7, width: 0.14 },
  wii: { ...KEEP, plastic: "#e4e6e8", mark: "WII", height: 1.9, width: 0.16, band: 0.035 },
  wiiu: { ...KEEP, plastic: "#1b8fc6", mark: "WII U", word: "WII U", height: 1.9, width: 0.16 },
  gc: { ...KEEP, band: 0.035, plastic: "#17171a", mark: "GAMECUBE", height: 1.9, width: 0.16 },
  nds: { ...JEWEL, holds: "card", plastic: "#25262b", mark: "DS", height: 1.48, width: 0.18 },
  n3ds: { ...JEWEL, holds: "card", plastic: "#e2e4e6", mark: "3DS", height: 1.48, width: 0.16 },
  gb: { ...MODULE, plastic: "#8d8d8b", word: "GAME BOY", height: 1.5 },
  gbc: { ...MODULE, plastic: "#4c3a8c", word: "GAME BOY COLOR", height: 1.5 },
  gba: { ...MODULE, plastic: "#33343b", word: "GAME BOY ADVANCE", height: 1.4 },
  nes: { ...CARD, mark: "NES", height: 1.78, width: 0.24 },
  snes: { ...CARD, mark: "SNES", height: 1.2, width: 0.27 },
  n64: { ...CARD, mark: "N64", height: 1.2, width: 0.27 },
  genesis: { ...KEEP, holds: "module", band: 0.04, plastic: "#141416", mark: "GENESIS", height: 1.8, width: 0.25 },
  mastersystem: { ...KEEP, holds: "module", band: 0.04, plastic: "#d8d9da", mark: "MASTER", height: 1.8, width: 0.25 },
  gamegear: { ...CARD, mark: "GAME GEAR", height: 1.6, width: 0.22 },
  sega32x: { ...CARD, mark: "32X", height: 1.8, width: 0.25 },
  segacd: { ...JEWEL, plastic: "#1b1b1e", mark: "CD" },
  saturn: { ...KEEP, plastic: "#16161a", mark: "SATURN", word: "SEGA SATURN", height: 1.9, width: 0.2 },
  dreamcast: { ...JEWEL, plastic: "#d9dde2", mark: "DC" },
  "3do": { ...JEWEL, plastic: "#1b1b1e", mark: "3DO", width: 0.17 },
  dos: { ...CARD, mark: "PC", height: 1.86, width: 0.32 },
};
/** Was zwischen Brett und Rückwand passt. */
const DEEPEST = 1.64;
/** `ratio`: übliches Seitenverhältnis der Cover; `color` nimmt eine Konsole, für die es hier keine Hülle gibt. */
export function consoleCase(system: string, name: string, ratio: number, color = "#2a2a30"): Case {
  const known = CONSOLES[system] ?? { ...KEEP, plastic: color, height: ratio > 0.9 ? 1.5 : 1.84, width: 0.19 };
  // Zur Switch 2 gibt es oft nur Querformate, ihre Hülle ist trotzdem hochkant.
  const shape = system === "switch2" ? 0.62 : ratio;
  const depth = (known.height - known.band - known.foot) * shape + 2 * (known.side ?? 0.025);
  return { ...known, discless: true, depth: Math.min(DEEPEST, depth), width: known.width + ((hash(name) >>> 4) % 3) * 0.004 };
}
