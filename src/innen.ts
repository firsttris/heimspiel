// Was in der Hülle eines Spiels steckt: links zum Lesen das Heft, bei Pappschachteln die Rückseite, daneben zum Schauen wie bei Filmen und Serien Trailer, Bewertungen und Knöpfe.
import { FaImages, FaRegStar, FaStar } from "react-icons/fa";

import { mediaOf } from "./GamePage";
import type { Inside, Knopf } from "./Regal";
import { infoFor } from "./Side";
import type { Info } from "./info";
import { type App, actionLabel, coverUrls, heroUrls, isFavorite, isPlayable, isShelved, openDetails, play, progress, shelfOf, statusText, toggleFavorite } from "./steam";

/** Ohne eigenes Hintergrundbild lohnt es sich, kurz auf die Bilder aus dem Shop zu warten. */
const PICTURE_MS = 1200;
/** So viele Angaben stehen auf einer Pappschachtel nebeneinander. */
const BOX_FACTS = 3;
/** Mehr Text passt nicht ins Heft. */
const FULL_CHARS = 1500;
const prose = (info: Info) =>
  info.about
    .filter((b) => b.kind === "text")
    .map((b) => b.text)
    .join("\n")
    .slice(0, FULL_CHARS) || info.text;

async function gameInside(app: App): Promise<Inside> {
  const { case: box, ...shelf } = shelfOf(app)!;
  const covers = coverUrls(app);
  let info: Info | undefined;
  let favorite = isFavorite(app);
  const loading = infoFor(app).then(
    (i) => void (info = i),
    (e) => console.error("[heimspiel]", e),
  );
  const heroes = heroUrls(app);
  if (!heroes.length) await Promise.race([loading, new Promise((r) => window.setTimeout(r, PICTURE_MS))]);
  const pictures = () => [...heroes, ...(info?.hero ? [info.hero] : [])];
  return {
    backdrop: pictures(),
    loading,
    list: [
      {
        item: { small: covers, large: covers, ...shelf, case: box, name: app.display_name },
        title: app.display_name,
        label: box.word ?? box.mark ?? "",
        lines: () => [],
        text: () => (info ? prose(info) : app.own?.text) ?? "",
        shots: () => info?.shots.filter((s) => s.still).map((s) => s.small) ?? [],
        facts: () =>
          (
            [
              ["Entwickler", info?.developer || info?.publisher],
              ["Erschienen", info?.release],
              [
                "Spielbar als",
                info?.features
                  .filter((f) => !f.includes("ontroller"))
                  .slice(0, 3)
                  .join(", "),
              ],
              ["Emulator", info?.emulator],
            ] as [string, string | undefined][]
          )
            .filter((x): x is [string, string] => !!x[1])
            .slice(0, box.card ? BOX_FACTS : undefined),
        first: () => 0,
        about: () => {
          const pct = progress(app);
          const buttons: Knopf[] = [{ label: pct !== undefined ? `Lädt ${pct} %` : actionLabel(app), starts: isPlayable(app), run: () => play(app) }];
          const media = info ? mediaOf(info) : [];
          const film = media.findIndex((m) => m.kind !== "shot");
          const shot = media.findIndex((m) => m.kind === "shot" && !m.back);
          const back = media.findIndex((m) => m.back);
          const mark = app.own ? app.own.setFavorite : app.store ? undefined : async () => toggleFavorite(app);
          if (mark) buttons.push({ label: "Favorit", icon: favorite ? FaStar : FaRegStar, run: () => mark((favorite = !favorite)) });
          // Zur echten Rückseite blättert man von den Bildern aus weiter.
          if (shot >= 0) buttons.push({ label: "Bilder", icon: FaImages, look: shot });
          else if (back >= 0) buttons.push({ label: "Rückseite", icon: FaImages, look: back });
          const screen = film >= 0 ? { label: "Vollbild", look: film } : shot >= 0 ? { label: "Vollbild", look: shot } : undefined;
          return { title: app.display_name, episode: "", status: statusText(app), text: info?.text || app.own?.text || "", pictures: pictures(), ratings: [], info, media, screen, buttons };
        },
        open: () => openDetails(app),
      },
    ],
  };
}

/** Was beim Aufklappen erscheint; ohne Angabe öffnet sich gleich die Seite. */
export function insideOf(app: App): (() => Promise<Inside>) | undefined {
  if (app.own?.inside) return app.own.inside;
  if (app.own?.direct || !isShelved(app)) return undefined;
  return () => gameInside(app);
}
