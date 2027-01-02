import { ago, slug } from "./zeit.mjs";

/* ---------- PC-Spiele ---------- */

// Name, Motiv, Unterzeile, Studio, zuletzt gespielt vor … Tagen, Spielstunden, Bewertung, Jahr, Favorit, installiert
const GAME_ROWS = [
  ["Sternenfahrt", "weltall", "Jenseits der Karte", "Lichtjahr Studio", 0, 47, 94, 2025, true],
  ["Nordwind", "berge", "", "Tintenfass", 1, 23, 91, 2024, true],
  ["Kupferherz", "formen", "", "Messingwerk", 2, 12, 88, 2026],
  ["Neonkurier", "synth", "Letzte Schicht", "Nachtschicht Games", 3, 31, 86, 2025],
  ["Der letzte Leuchtturm", "leuchtturm", "", "Salzwind", 5, 9, 95, 2023, true],
  ["Tiefenrausch", "tiefsee", "", "Blauzone", 8, 18, 83, 2024],
  ["Waldläufer", "wald", "Das Flüstern", "Moosgrün", 11, 64, 92, 2022],
  ["Sandmeer", "wueste", "", "Dünenklang", 15, 6, 79, 2026],
  ["Frostgrat", "polarlicht", "", "Eiskante", 21, 14, 84, 2025],
  ["Pixelkönig", "pixel", "", "Acht Bit Hof", 26, 5, 90, 2021],
  ["Wolkenreich", "inseln", "Die schwebenden Höfe", "Windrad", 34, 27, 89, 2024],
  ["Glutberg", "vulkan", "", "Aschefunke", 41, 11, 81, 2023],
  ["Rostige Gleise", "gleise", "", "Stellwerk Neun", 55, 40, 87, 2022],
  ["Schloss Rabenfels", "burg", "", "Kerzenschein", 70, 8, 85, 2025],
  ["Die Lange Nacht", "stadt", "", "Laternenlicht", 96, 16, 93, 2026],
  ["Birkenhain", "wald", "", "Moosgrün", 101, 4, 84, 2023],
  ["Der Bergpass", "berge", "", "Tintenfass", 112, 2, 80, 2022],
  ["Messingherz", "formen", "", "Messingwerk", 130, 7, 76, 2021],
  ["Lichterfahrt", "synth", "", "Nachtschicht Games", 140, 9, 82, 2024],
  ["Brandungswache", "leuchtturm", "", "Salzwind", 150, 5, 75, 2023],
  ["Perlentaucher", "tiefsee", "", "Blauzone", 160, 6, 86, 2025],
  ["Eisläufer", "polarlicht", "", "Eiskante", 170, 2, 73, 2022],
  ["Dampf und Ruß", "gleise", "", "Stellwerk Neun", 180, 12, 88, 2020],
  ["Aschenland", "vulkan", "", "Aschefunke", 190, 3, 79, 2021],
  ["Turmwächter", "burg", "", "Kerzenschein", 200, 8, 83, 2024],
  ["Dachgärten", "stadt", "", "Laternenlicht", 210, 4, 77, 2026],
  ["Kometenpost", "weltall", "", "Lichtjahr Studio", 220, 1, 81, 2025],
  ["Mondgärten", "weltall", "", "Lichtjahr Studio", 0, 0, 82, 2026],
  ["Kleine Inseln", "inseln", "", "Windrad", 0, 0, 77, 2023],
  ["Schattenzirkel", "burg", "", "Kerzenschein", 0, 0, 80, 2024, false, false],
];
export const GAMES = GAME_ROWS.map(([name, motif, kicker, studio, last, hours, rating, year, favorite, installed = true], i) => ({
  appid: 900100 + i,
  name,
  motif,
  kicker,
  studio,
  last: hours ? ago(last, i % 5) : 0,
  minutes: hours * 60,
  rating,
  year,
  favorite: !!favorite,
  installed,
  id: slug(name),
  variant: i % 3,
}));

/** Was nur in den Stores liegt und noch nicht eingerichtet ist. */
export const STORE_GAMES = [
  ["Lavendelfeld", "berge", "epic"],
  ["Orbitalstation Vier", "weltall", "gog"],
  ["Hafenmeister", "leuchtturm", "gog"],
  ["Stadt aus Glas", "stadt", "amazon"],
].map(([name, motif, source], i) => ({ key: `${source}:${slug(name)}`, name, motif, source, id: slug(name), variant: (i + 1) % 3 }));
