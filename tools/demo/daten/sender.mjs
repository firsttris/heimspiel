import { day, ago, slug } from "./zeit.mjs";

/* ---------- Live-TV ---------- */

// Name, Bildmarke, Farbe, Art, Paket, Favorit, Sendungen
const TV_ROWS = [
  [
    "Eins Nord",
    0,
    "#14427a",
    ["tv", "news"],
    "dach",
    1,
    [
      ["Der Nordblick", "news", 30],
      ["Küstenkrimi: Das leere Boot", "series", 90],
      ["Wetter an der Küste", "news", 15],
      ["Talk am Kai", "show", 60],
      ["Der Kartograf", "film", 120],
    ],
  ],
  [
    "Zweites",
    4,
    "#b4551c",
    ["tv"],
    "dach",
    2,
    [
      ["Rätsel vor Acht", "show", 45],
      ["Die Uhrmacherin", "series", 45],
      ["Nachrichten", "news", 15],
      ["Das Salz der Berge", "film", 135],
      ["Spätlese", "show", 60],
    ],
  ],
  [
    "Kanal Drei",
    1,
    "#6a2f86",
    ["tv", "show"],
    "dach",
    3,
    [
      ["Küche ohne Plan", "show", 60],
      ["Wer baut das höchste Haus?", "show", 105],
      ["Küstenfunk", "series", 30],
      ["Nachtcafé", "show", 75],
    ],
  ],
  [
    "Kulturwelle TV",
    3,
    "#0f6e6a",
    ["tv", "music", "doc"],
    "dach",
    0,
    [
      ["Konzert im alten Speicher", "music", 90],
      ["Die Farben der Wüste", "doc", 45],
      ["Blaue Stunde", "film", 105],
    ],
  ],
  [
    "Doku Atlas",
    5,
    "#2d5e34",
    ["doc"],
    "dach",
    4,
    [
      ["Giganten der Tiefsee", "doc", 45],
      ["Gleise durch die Berge", "doc", 45],
      ["Inseln im Nebel", "doc", 60],
      ["Vulkane: Die Glut darunter", "doc", 50],
    ],
  ],
  [
    "Kinderinsel",
    2,
    "#c2365f",
    ["kids"],
    "dach",
    0,
    [
      ["Kleiner Kompass", "kids", 25],
      ["Pilzwald-Bande", "kids", 25],
      ["Wolkensegler", "kids", 30],
      ["Gute-Nacht-Boot", "kids", 10],
    ],
  ],
  [
    "Filmhaus",
    4,
    "#8c1f28",
    ["film"],
    "dach",
    0,
    [
      ["Orbit 9", "film", 140],
      ["Papierboote", "film", 100],
      ["Unter dem Eis", "film", 125],
    ],
  ],
  [
    "Serienzeit",
    1,
    "#37439b",
    ["series"],
    "dach",
    0,
    [
      ["Tal der Raben", "series", 55],
      ["Hafenlichter", "series", 50],
      ["Station Polarstern", "series", 55],
    ],
  ],
  [
    "Nachrichten 24",
    0,
    "#1d2b3f",
    ["news"],
    "dach",
    0,
    [
      ["Der Stand der Dinge", "news", 30],
      ["Börse kompakt", "news", 15],
      ["Das Interview", "news", 30],
    ],
  ],
  [
    "Natur Pur",
    3,
    "#4a6b1f",
    ["doc"],
    "dach",
    0,
    [
      ["Wälder im Winter", "doc", 45],
      ["Nachts im Moor", "doc", 30],
      ["Der Zug der Kraniche", "doc", 60],
    ],
  ],
  [
    "Stadt TV",
    5,
    "#7a4a12",
    ["tv"],
    "dach",
    0,
    [
      ["Rathausrunde", "news", 30],
      ["Marktplatz", "show", 45],
      ["Stadtgeschichten", "doc", 30],
    ],
  ],
  [
    "Sportdeck",
    2,
    "#0d6b3c",
    ["sport"],
    "dach",
    0,
    [
      ["Rudern: Finale der Achter", "sport", 90],
      ["Klettern am Fels", "sport", 60],
      ["Sport am Abend", "sport", 45],
    ],
  ],
];
export const CHANNELS = TV_ROWS.map(([name, mark, color, kinds, pack, fav, shows], i) => ({
  id: `tv-${slug(name)}`,
  name,
  mark,
  color,
  kinds,
  pack,
  favOrder: fav || null,
  favorite: !!fav,
  last: i === 4 ? ago(0, 3) : 0,
  shows,
  group: "Fernsehen",
  badge: "HD",
  radio: false,
}));

const RATINGS = { "Das Salz der Berge": [8.2, 2025], "Der Kartograf": [7.9, 2022], "Orbit 9": [8.6, 2026], "Blaue Stunde": [7.4, 2023], Papierboote: [7.6, 2024], "Unter dem Eis": [7.7, 2025] };
/** Das Programm eines Senders: seit heute früh reihum, auf fünf Minuten gerundet. */
export function programme(channel, index) {
  const midnight = new Date().setHours(0, 0, 0, 0) / 1000;
  const out = [];
  // let: Sendung reiht sich an Sendung
  let start = midnight - 7200 + (index % 4) * 900;
  // let: bis zum Ende des Programms
  for (let i = 0; start < midnight + 2 * day; i++) {
    const [title, genre, minutes] = channel.shows[(i + index) % channel.shows.length];
    const stop = start + minutes * 60;
    const [rating, year] = (genre === "film" && RATINGS[title]) || [];
    out.push({ start, stop, title, genre, rating, year, desc: "Aus der Reihe, die zeigt, was sonst im Verborgenen bleibt: Menschen, Orte und eine Frage, die sich erst am Ende beantworten lässt." });
    start = stop;
  }
  return out;
}

// Taste am Radio und Sendernamen
const RADIO_ROWS = {
  favoriten: ["Radio Leuchtturm", "Welle Nord", "Klangwerk", "Nachtfunk", "Stadtradio 7"],
  pop: ["Welle Nord", "Stadtradio 7", "Sonnendeck FM", "Küstenradio", "Pop Anker", "Dachterrasse", "Morgenrot 98", "Radio Kompass"],
  rock: ["Rockhafen", "Verstärker FM", "Kellerclub", "Lautwerk"],
  dance: ["Dance Deck", "Nachtfunk", "Pulsraum", "Basslinie"],
  oldies: ["Retro Sonne", "Kassettenradio", "Goldene Nadel"],
  schlager: ["Schlagerboot", "Herzwelle"],
  klassik: ["Klassik am Fluss", "Klangwerk", "Saitenspiel"],
  news: ["Deutschlandbrief", "Info Kai"],
  kinder: ["Radio Purzelbaum"],
  regional: ["Radio Leuchtturm", "Bergfunk", "Inselwelle"],
};
const BAND_COLORS = ["#a8452a", "#1d5c74", "#5b3a86", "#3d6b33", "#8a6a16", "#93304f"];
export const STATIONS = [...new Set(Object.values(RADIO_ROWS).flat())].map((name, i) => {
  const band = Object.keys(RADIO_ROWS).find((b) => b !== "favoriten" && RADIO_ROWS[b].includes(name));
  const fav = RADIO_ROWS.favoriten.indexOf(name) + 1;
  return { id: `radio-${slug(name)}`, name, mark: (i * 5) % 6, color: BAND_COLORS[i % 6], kinds: ["radio"], band, pack: "dach", favOrder: fav || null, favorite: !!fav, last: 0, group: "Radio", badge: "Radio", radio: true };
});
export const SONGS = [
  ["Marlen Voss", "Weite See"],
  ["Die Gezeiten", "Laternen"],
  ["Jonte & Band", "Sommer im Speicher"],
  ["Nachtfalter", "Neonregen"],
];
