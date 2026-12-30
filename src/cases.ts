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
