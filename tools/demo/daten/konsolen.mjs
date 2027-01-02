import { ago } from "./zeit.mjs";

/* ---------- Konsolen ---------- */

const ALL_CONSOLES = [
  ["nes", "Nintendo Entertainment System", "Nintendo", "1983", "#b9303a", 0.71, 214, "Die graue Kiste mit der Klappe, mit der für viele alles anfing."],
  ["snes", "Super Nintendo", "Nintendo", "1990", "#6a5ea8", 1.37, 187, "Sechzehn Bit, Mode 7 und Module, die man erst einmal auspusten musste."],
  ["n64", "Nintendo 64", "Nintendo", "1996", "#2f7d4f", 1.37, 96, "Vier Anschlüsse für Controller und der erste Stick, den alle kannten."],
  ["gc", "Nintendo GameCube", "Nintendo", "2001", "#5b4b9e", 0.71, 74, "Der kleine Würfel mit Henkel und winzigen Discs."],
  ["gba", "Nintendo Game Boy Advance", "Nintendo", "2001", "#43519a", 1.0, 152, "Quer gehalten, ohne Licht und trotzdem überall dabei."],
  ["genesis", "Sega Mega Drive", "Sega", "1988", "#2b2b30", 0.71, 133, "Schwarz, schnell und laut."],
  ["saturn", "Sega Saturn", "Sega", "1994", "#37506e", 0.64, 61, "Zwei Prozessoren und Spiele in hohen Hüllen."],
  ["dreamcast", "Sega Dreamcast", "Sega", "1998", "#d7641f", 1.0, 58, "Segas letzte Konsole, mit Bildschirm im Speicherblock."],
  ["psx", "Sony PlayStation", "Sony", "1994", "#6d6f78", 1.0, 241, "CDs statt Module, und eine Speicherkarte für alles."],
  ["ps2", "Sony PlayStation 2", "Sony", "2000", "#1f3f8f", 0.71, 308, "Hochkant oder quer, und nebenbei der erste DVD-Player im Haus."],
];
export const CONSOLES = ALL_CONSOLES.map(([id, label, maker, year, color, ratio, count, text]) => ({ id, label, maker, year, color, ratio, count, text, art: id }));

// Spiele je Konsole: Name und Motiv
const ROM_ROWS = {
  snes: [
    ["Drachental", "berge"],
    ["Sternenlanze", "weltall"],
    ["Hexenmühle", "burg"],
    ["Korallenkrone", "tiefsee"],
    ["Turbo Nacht", "synth"],
    ["Pilzwald", "wald"],
    ["Eisfestung", "polarlicht"],
    ["Dampfbahn Express", "gleise"],
  ],
  nes: [
    ["Ritter Rostbart", "pixel"],
    ["Mondmission", "weltall"],
    ["Burg der Schatten", "burg"],
    ["Dschungelpfad", "wald"],
    ["Lavasprung", "vulkan"],
    ["Taucher Timo", "tiefsee"],
  ],
  n64: [
    ["Wolkensegler", "inseln"],
    ["Gipfelstürmer", "berge"],
    ["Kometenrennen", "weltall"],
    ["Tempel der Dünen", "wueste"],
    ["Laternenfest", "stadt"],
    ["Feuerinsel", "vulkan"],
  ],
  gc: [
    ["Lichtwächter", "leuchtturm"],
    ["Nebelmoor", "wald"],
    ["Sturmflug", "inseln"],
    ["Neonliga", "synth"],
    ["Polarexpedition", "polarlicht"],
    ["Uhrwerkstadt", "formen"],
  ],
  genesis: [
    ["Neonfaust", "synth"],
    ["Blitzläufer", "stadt"],
    ["Höhlenforscher", "vulkan"],
    ["Sternenpirat", "weltall"],
    ["Kaktusduell", "wueste"],
    ["Bergfeste", "burg"],
  ],
  saturn: [
    ["Mondtheater", "stadt"],
    ["Kristallsee", "tiefsee"],
    ["Panzerbahn", "gleise"],
    ["Himmelsgarten", "inseln"],
    ["Nachtwache", "burg"],
  ],
  dreamcast: [
    ["Wellenreiter", "leuchtturm"],
    ["Funkstadt", "synth"],
    ["Aschewind", "vulkan"],
    ["Tiefenbahn", "gleise"],
    ["Orbitball", "weltall"],
  ],
  psx: [
    ["Das Vermächtnis", "burg"],
    ["Staubpiste", "wueste"],
    ["Regenviertel", "stadt"],
    ["Nordlicht-Akte", "polarlicht"],
    ["Forsthaus", "wald"],
    ["Grubenfahrt", "gleise"],
    ["Tiefseestation", "tiefsee"],
  ],
  ps2: [
    ["Himmelsstürmer", "inseln"],
    ["Rote Dünen", "wueste"],
    ["Funkstille", "weltall"],
    ["Das Glockenspiel", "formen"],
    ["Brandung", "leuchtturm"],
    ["Schneeblind", "polarlicht"],
  ],
  gba: [
    ["Kleiner Kompass", "inseln"],
    ["Münzkönig", "pixel"],
    ["Wurzelreich", "wald"],
    ["Sandläufer", "wueste"],
    ["Sternschnuppe", "weltall"],
  ],
};
const EXT = { nes: "nes", snes: "sfc", n64: "z64", gc: "rvz", genesis: "md", saturn: "chd", dreamcast: "chd", psx: "chd", ps2: "chd", gba: "gba" };
export const ROMS = Object.fromEntries(
  Object.entries(ROM_ROWS).map(([system, rows], s) => [
    system,
    rows.map(([name, motif], i) => ({
      system,
      path: `${name}.${EXT[system]}`,
      name,
      motif,
      variant: (i + s) % 3,
      favorite: i === 1 || (system === "snes" && i === 0),
      last: i === 0 ? ago(1 + s * 3) : system === "snes" && i < 3 ? ago(i * 9) : 0,
      rating: 72 + ((i * 7 + s * 5) % 25),
      year: String(Number(CONSOLES.find((c) => c.id === system).year) + 1 + (i % 5)),
    })),
  ]),
);
