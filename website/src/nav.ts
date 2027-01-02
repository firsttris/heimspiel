import { type Nav, titles as titlesOf } from "@speicherstadt/docs";

export const languages = { de: "Deutsch" };

/** Die Seitenleiste: Datei ohne .md, dann ihr Name, auch Titel der Seite. */
export const nav: Nav = [
  ["index", "Start"],
  { label: "Loslegen", items: [["installation", "Installation"], ["bedienung", "Bedienung"]] },
  {
    label: "Funktionen",
    items: [
      ["spiele", "Spiele und Konsolen"],
      ["regal", "Regal und Vitrine"],
      ["filme", "Filme und Serien"],
      ["live-tv", "Live-TV und Radio"],
      ["mediathek", "Mediathek"],
      ["streaming", "YouTube, Netflix und Prime"],
      ["geraete", "Mehrere Geräte"],
    ],
  },
  { label: "Betrieb", items: [["updates", "Updates und Sicherung"], ["fehlersuche", "Fehlersuche"]] },
  { label: "Projekt", items: [["entwicklung", "Entwicklung"]] },
];

export const titles = titlesOf(nav, Object.keys(languages));
