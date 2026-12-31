// Was in der Hülle eines Spiels steckt: links das Heft mit der Beschreibung, daneben starten, Trailer, Bilder und Bewertungen.
import { mediaOf } from "./GamePage";
import type { Inside, Knopf } from "./Regal";
import { infoFor } from "./Side";
import type { Info } from "./info";
import { type App, actionLabel, coverUrls, heroUrls, isFavorite, isPlayable, isShelved, openDetails, play, progress, shelfOf, statusText, toggleFavorite } from "./steam";

/** Ohne eigenes Hintergrundbild lohnt es sich, kurz auf die Bilder aus dem Shop zu warten. */
const PICTURE_MS = 1200;
/** Ab so viel Text ist das Heft auch ohne die lange Beschreibung voll. */
const ENOUGH_CHARS = 700;

function prose(info: Info): string {
  const parts = [info.text];
  for (const b of info.about) {
    if (parts.join("").length > ENOUGH_CHARS) break;
    if (b.kind === "text" && !info.text.includes(b.text)) parts.push(b.text);
  }
  return parts.filter(Boolean).join("\n");
}

async function gameInside(app: App): Promise<Inside> {
  const { case: box, ...shelf } = shelfOf(app)!;
  const covers = coverUrls(app);
  let info: Info | undefined;
  let done = false;
  let favorite = isFavorite(app);
  const loading = infoFor(app)
    .then((i) => void (info = i), (e) => console.error("[heimspiel]", e))
    .finally(() => (done = true));
  const heroes = heroUrls(app);
  if (!heroes.length) await Promise.race([loading, new Promise((r) => window.setTimeout(r, PICTURE_MS))]);
  const pictures = () => [...heroes, ...(info?.hero ? [info.hero] : [])];
  return {
    backdrop: pictures(),
    loading,
    list: [{
      item: { small: covers, large: covers, ...shelf, case: box, name: app.display_name },
      title: app.display_name,
      label: box.word ?? box.mark ?? "",
      lines: () => [],
      text: () => (info && prose(info)) || app.own?.text || (done ? "Zu diesem Spiel gibt es keine Beschreibung." : ""),
      facts: () => ([
        ["Entwickler", info?.developer || info?.publisher],
        ["Erschienen", info?.release],
        ["Spielbar als", info?.features.filter((f) => !f.includes("ontroller")).slice(0, 3).join(", ")],
        ["Emulator", info?.emulator],
      ] as [string, string | undefined][]).filter((x): x is [string, string] => !!x[1]),
      first: () => 0,
      about: () => {
        const pct = progress(app);
        const buttons: Knopf[] = [{ label: pct !== undefined ? `Lädt ${pct} %` : actionLabel(app), starts: isPlayable(app), run: () => play(app) }];
        const media = info ? mediaOf(info) : [];
        const film = media.findIndex((m) => m.kind !== "shot");
        const shot = media.findIndex((m) => m.kind === "shot");
        if (film >= 0) buttons.push({ label: "Trailer", look: film });
        if (shot >= 0) buttons.push({ label: "Bilder", look: shot });
        const mark = app.own ? app.own.setFavorite : app.store ? undefined : async () => toggleFavorite(app);
        if (mark) buttons.push({ label: favorite ? "★  Favorit" : "☆  Favorit", run: () => mark((favorite = !favorite)) });
        buttons.push({ label: "Alle Angaben", run: () => openDetails(app) });
        return { title: app.display_name, episode: "", status: statusText(app), text: "", pictures: pictures(), ratings: [], info, media, buttons };
      },
      open: () => openDetails(app),
    }],
  };
}

/** Was beim Aufklappen erscheint; ohne Angabe öffnet sich gleich die Seite. */
export function insideOf(app: App): (() => Promise<Inside>) | undefined {
  if (app.own?.inside) return app.own.inside;
  if (app.own?.direct || !isShelved(app) || shelfOf(app)?.case.holds === "module") return undefined;
  return () => gameInside(app);
}
