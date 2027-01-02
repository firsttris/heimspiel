/* ---------- Mediathek ---------- */

const show = (title, motif, sender, line, minutes, extra = {}) => ({ title, motif, sender, line, minutes, ...extra });
export const MEDIA_ROWS = [
  [
    "weiter",
    "Weiterschauen",
    [
      show("Giganten der Tiefsee", "tiefsee", "Doku Atlas", "Doku", 44, { progress: 0.6 }),
      show("Küstenkrimi: Das leere Boot", "leuchtturm", "Eins Nord", "Krimi", 89, { progress: 0.35 }),
      show("Die Farben der Wüste", "wueste", "Kulturwelle", "Reportage", 45, { progress: 0.8 }),
      show("Gleise durch die Berge", "gleise", "Zweites", "Doku", 43, { progress: 0.15 }),
    ],
  ],
  [
    "highlights",
    "Highlights der Woche",
    [
      show("Das Wunder der Polarnacht", "polarlicht", "Eins Nord", "Dokumentarfilm", 88),
      show("Die Stadt, die nie schläft", "stadt", "Zweites", "Reportage", 45),
      show("Inseln im Nebel", "inseln", "Kulturwelle", "Naturfilm", 52),
      show("Der Berg ruft zurück", "berge", "Doku Atlas", "Abenteuer", 59),
      show("Feuer aus der Tiefe", "vulkan", "Zweites", "Wissen", 44),
      show("Im Reich der alten Bäume", "wald", "Eins Nord", "Natur", 43),
    ],
  ],
  [
    "filme",
    "Filme in der Mediathek",
    [
      show("Die Fährfrau", "leuchtturm", "Eins Nord", "Drama", 91, { film: true }),
      show("Sommer auf Gleis 4", "gleise", "Zweites", "Komödie", 88, { film: true }),
      show("Der Turmfalke", "burg", "Kulturwelle", "Krimi", 95, { film: true }),
      show("Sandkorn", "wueste", "Zweites", "Drama", 102, { film: true }),
      show("Mondfahrt für Anfänger", "weltall", "Eins Nord", "Komödie", 86, { film: true }),
      show("Schneegestöber", "polarlicht", "Kanal Drei", "Familie", 84, { film: true }),
      show("Das Uhrwerk", "formen", "Kulturwelle", "Thriller", 99, { film: true }),
      show("Lange Wege", "berge", "Eins Nord", "Drama", 90, { film: true }),
    ],
  ],
  [
    "serien",
    "Serien zum Durchschauen",
    [
      show("Deichwache", "inseln", "Eins Nord", "", 45, { series: 3 }),
      show("Revier Nachtschatten", "stadt", "Zweites", "", 45, { series: 5 }),
      show("Funkhaus", "synth", "Kanal Drei", "", 30, { series: 2 }),
      show("Die Försterin", "wald", "Zweites", "", 44, { series: 6 }),
      show("Glutrot", "vulkan", "Kulturwelle", "", 50, { series: 1 }),
      show("Untiefen", "tiefsee", "Eins Nord", "", 48, { series: 2 }),
      show("Hinter den Mauern", "burg", "Kanal Drei", "", 52, { series: 1 }),
      show("Endstation", "gleise", "Zweites", "", 46, { series: 4 }),
    ],
  ],
];
