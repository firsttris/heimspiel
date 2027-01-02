// Kleine Symbole für Steams eigene Liste. Steam trägt sie in voller Größe mit sich herum, deshalb kommen sie klein an.
import { callable } from "@decky/api";

import { ownShortcuts } from "./eintraege";
import { NETFLIX, PRIME, ROM_LAUNCHER, YOUTUBE } from "./steam";

declare const SteamClient: any;

const api = {
  source: callable<[gameId: string, cover: string | null], { data: string; type: string } | null>("icon_source"),
  save: callable<[name: string, png: string], string>("save_icon"),
};

const SIZE = 128;
const tile = (ground: string, drawing: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 128 128"><rect width="128" height="128" rx="26" fill="${ground}"/>${drawing}</svg>`;
const gamepad =
  "M480.07 96H160a160 160 0 1 0 114.24 272h91.52A160 160 0 1 0 480.07 96zM248 268a12 12 0 0 1-12 12h-52v52a12 12 0 0 1-12 12h-24a12 12 0 0 1-12-12v-52H84a12 12 0 0 1-12-12v-24a12 12 0 0 1 12-12h52v-52a12 12 0 0 1 12-12h24a12 12 0 0 1 12 12v52h52a12 12 0 0 1 12 12zm216 76a40 40 0 1 1 40-40 40 40 0 0 1-40 40zm64-96a40 40 0 1 1 40-40 40 40 0 0 1-40 40z";
/** Was Heimspiel selbst anlegt, hat kein Bild, das man holen könnte. */
const DRAWN: { name: string; is: (title: string) => boolean; svg: string }[] = [
  { name: "youtube", is: (t) => YOUTUBE.test(t), svg: tile("#ff0033", '<path fill="#fff" d="M48 36v56l46-28z"/>') },
  {
    name: "netflix",
    is: (t) => NETFLIX.test(t),
    svg: tile(
      "#141414",
      '<path transform="translate(16 16) scale(4)" fill="#e50914" d="m5.398 0 8.348 23.602c2.346.059 4.856.398 4.856.398L10.113 0H5.398zm8.489 0v9.172l4.715 13.33V0h-4.715zM5.398 1.5V24c1.873-.225 2.81-.312 4.715-.398V14.83L5.398 1.5z"/>',
    ),
  },
  {
    name: "prime",
    is: (t) => PRIME.test(t),
    svg: tile("#1a98ff", '<g fill="#fff" font-family="sans-serif" font-weight="700" font-size="35" text-anchor="middle"><text x="64" y="58">prime</text><text x="64" y="92">video</text></g>'),
  },
  { name: "konsolenspiel", is: (t) => t === ROM_LAUNCHER, svg: tile("#ff6a1f", `<path transform="translate(16 25.6) scale(.15)" fill="#fff" d="${gamepad}"/>`) },
];

/** Passt ein Bild in ein Quadrat ein; von hohen Covern bleibt der obere Teil, dort steht meist der Titel. */
async function small(url: string): Promise<string> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const pen = canvas.getContext("2d")!;
  pen.imageSmoothingQuality = "high";
  pen.drawImage(img, (img.naturalWidth - side) / 2, 0, side, side, 0, 0, SIZE, SIZE);
  return canvas.toDataURL("image/png").split(",")[1];
}

/** Je Sitzung ein Versuch; was nicht klappt, etwa ohne Netz, holt der nächste Start nach. */
const tried = new Set<number>();

/** Gibt jedem eigenen Eintrag ohne Symbol eines. Selbst gewählte bleiben. `games`: Spiel und Cover je Steam-Eintrag. */
export async function giveIcons(games: Map<number, { id: string; cover: string | null }>, stopped: () => boolean = () => false) {
  for (const app of ownShortcuts()) {
    if (stopped()) return;
    const drawn = DRAWN.find((d) => d.is(app.display_name ?? ""));
    const game = games.get(app.appid);
    if (app.icon_data || tried.has(app.appid) || (!drawn && !game)) continue;
    tried.add(app.appid);
    try {
      const pic = drawn ? { data: btoa(drawn.svg), type: "image/svg+xml" } : await api.source(game!.id, game!.cover);
      if (!pic) continue;
      SteamClient.Apps.SetShortcutIcon(app.appid, await api.save(drawn?.name ?? game!.id, await small(`data:${pic.type};base64,${pic.data}`)));
    } catch (e) {
      console.warn(`[heimspiel] Symbol für ${app.display_name}`, e);
    }
  }
}
