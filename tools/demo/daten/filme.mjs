import { now, day, slug } from "./zeit.mjs";

/* ---------- Filme und Serien ---------- */

// Titel, Motiv, Jahr, Minuten, Genres, Note, Qualität, Beschreibung
const MOVIE_ROWS = [
  [
    "Das Salz der Berge",
    "berge",
    2025,
    128,
    ["Drama", "Abenteuer"],
    8.2,
    "4K",
    "Eine Salzhändlerin führt ihre Karawane ein letztes Mal über den Pass. Hinter ihr liegt ein Dorf, das sie nicht mehr will, vor ihr ein Winter, der zu früh kommt.",
  ],
  ["Nachtzug nach Norden", "gleise", 2024, 112, ["Thriller"], 7.8, "1080p", "Zwischen zwei Grenzen verschwindet ein Fahrgast aus einem verschlossenen Abteil. Die Schaffnerin hat sechs Stunden, bis der Zug hält."],
  ["Blaue Stunde", "stadt", 2023, 104, ["Drama", "Romanze"], 7.4, "1080p", "Zwei Nachtschichten, ein Imbiss und eine Stadt, die nie ganz dunkel wird."],
  ["Orbit 9", "weltall", 2026, 137, ["Science-Fiction"], 8.6, "4K", "Die neunte Umlaufbahn war nie geplant. Als der Funk zur Erde abreißt, beginnt die Besatzung, die Logbücher ihrer Vorgänger zu lesen."],
  ["Der Kartograf", "inseln", 2022, 119, ["Abenteuer"], 7.9, "1080p", "Ein Zeichner soll eine Insel vermessen, die auf keiner Karte liegen darf."],
  ["Papierboote", "leuchtturm", 2024, 97, ["Familie", "Drama"], 7.6, "1080p", "Ein Sommer am Meer, ein alter Leuchtturmwärter und Briefe, die in Flaschen passen müssen."],
  ["Kupferstadt", "formen", 2025, 109, ["Animation", "Familie"], 8.0, "4K", "In einer Stadt aus Zahnrädern lernt ein Lehrling, dass nicht alles, was tickt, repariert werden will."],
  ["Die Glasbläserin", "vulkan", 2021, 101, ["Drama"], 7.2, "1080p", "Feuer, Sand und eine Werkstatt, die niemand erben möchte."],
  ["Wüstenpost", "wueste", 2023, 93, ["Komödie"], 7.1, "1080p", "Der langsamste Briefträger der Welt hat ein dringendes Paket."],
  ["Unter dem Eis", "tiefsee", 2025, 124, ["Thriller", "Science-Fiction"], 7.7, "4K", "Eine Bohrung trifft auf etwas, das antwortet."],
];
const SERIES_ROWS = [
  [
    "Hafenlichter",
    "leuchtturm",
    2024,
    48,
    ["Krimi", "Drama"],
    8.4,
    "Im Hafen von Westerkamp geht jede Nacht ein Licht zu viel an. Kommissarin Brandt zählt mit.",
    ["Ebbe", "Flut", "Nebelhorn", "Treibgut", "Lotsenfahrt", "Springtide", "Das neunte Licht", "Ankerplatz"],
    3,
  ],
  [
    "Station Polarstern",
    "polarlicht",
    2025,
    55,
    ["Science-Fiction", "Thriller"],
    8.7,
    "Sieben Forschende, sechs Monate Dunkelheit und ein Signal aus dem Eis.",
    ["Polarnacht", "Kernbohrung", "Funkfenster", "Weißfall", "Echo", "Der achte Mensch"],
    2,
  ],
  ["Die Uhrmacherin", "formen", 2023, 44, ["Historie", "Drama"], 8.1, "Eine Werkstatt, eine verbotene Erfindung und eine Stadt, die pünktlich sein will.", ["Unruh", "Federwerk", "Pendel", "Stundenschlag", "Sprungdeckel", "Gangreserve"], 1],
  ["Tal der Raben", "burg", 2022, 51, ["Fantasy"], 7.9, "Wer das Tal verlässt, vergisst. Wer bleibt, erinnert sich an zu viel.", ["Die Schwelle", "Schwarze Federn", "Der Turm", "Drei Schlüssel", "Rabenzeit", "Heimweg"], 2],
  ["Küstenfunk", "inseln", 2026, 28, ["Komödie"], 7.5, "Ein Inselsender, ein kaputter Mast und sehr viel Sendezeit.", ["Testbild", "Wetterbericht", "Wunschkonzert", "Sendepause", "Auf Empfang"], 1],
];
const file = (id, runtime, quality) => ({
  id,
  size: (quality === "4K" ? 38 : 11) * 1024 ** 3,
  edition: null,
  part: null,
  duration: runtime * 60,
  video: { codec: "hevc", width: quality === "4K" ? 3840 : 1920, height: quality === "4K" ? 2160 : 1080, hdr: quality === "4K" ? "HDR10" : null },
  audio: [
    { language: "ger", channels: 6 },
    { language: "eng", channels: 6 },
  ],
  subtitles: [{ language: "ger" }, { language: "eng" }],
});
const added = (i) => new Date((now - i * 2.3 * day) * 1000).toISOString();
export const FILMS = [
  ...MOVIE_ROWS.map(([title, motif, year, runtime, genres, rating, quality, overview], i) => ({
    id: i + 1,
    kind: "movie",
    title,
    motif,
    variant: i % 3,
    year,
    runtime,
    genres,
    rating,
    quality,
    overview,
    addedAt: added(i * 2),
    files: [file(100 + i, runtime, quality)],
  })),
  ...SERIES_ROWS.map(([title, motif, year, runtime, genres, rating, overview, names, count], i) => ({
    id: 41 + i,
    kind: "series",
    title,
    motif,
    variant: (i + 1) % 3,
    year,
    runtime,
    genres,
    rating,
    quality: "1080p",
    overview,
    addedAt: added(i * 2 + 1),
    episodes: names.length * count,
    seasonCount: count,
    seasons: Array.from({ length: count }, (_, s) => ({
      season: s + 1,
      episodes: names.map((name, e) => ({
        season: s + 1,
        episode: e + 1,
        title: s ? names[(e + s * 3) % names.length] : name,
        airDate: `${year + s}-0${1 + (e % 8)}-1${e % 9}`,
        runtime: runtime - 3 + ((e * 5) % 8),
        overview: "Eine neue Spur führt dorthin, wo niemand mehr suchen wollte, und eine alte Rechnung wird fällig.",
        files: [file(1000 + i * 100 + s * 20 + e, runtime, "1080p")],
      })),
    })),
  })),
].map((f) => ({ ...f, slug: slug(f.title) }));

const stand = (titleId, fileId, position, duration, days, season = null, episode = null, watched = false) => ({ titleId, season, episode, fileId, position, duration, watched, at: new Date((now - days * day) * 1000).toISOString() });
export const STANDS = [
  stand(4, 103, 3600, 137 * 60, 0.1),
  stand(41, 1023, 1500, 48 * 60, 0.4, 2, 4),
  ...[1, 2, 3].map((e) => stand(41, 1019 + e, null, null, 2, 2, e, true)),
  stand(1, 100, 1900, 128 * 60, 2),
  stand(42, 1103, 900, 55 * 60, 4, 1, 4),
  stand(2, 101, 4700, 112 * 60, 6),
  stand(44, 1301, 600, 51 * 60, 9, 1, 2),
  stand(7, 106, 2500, 109 * 60, 12),
];
