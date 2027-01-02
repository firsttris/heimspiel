// Symbole und Cover für Steams eigene Ansichten. Symbole trägt Steam in voller Größe mit sich herum, deshalb kommen sie klein an.
import { callable } from "@decky/api";

import { ownShortcuts } from "./eintraege";
import { NETFLIX, PRIME, ROM_LAUNCHER, YOUTUBE } from "./steam";

declare const appStore: any;
declare const SteamClient: any;

const api = {
  source: callable<[gameId: string, cover: string | null], { data: string; type: string } | null>("icon_source"),
  save: callable<[name: string, png: string], string>("save_icon"),
};

const SIZE = 128;
const svg = (width: number, height: number, body: string) => `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`)}`;
export const GAMEPAD =
  "M480.07 96H160a160 160 0 1 0 114.24 272h91.52A160 160 0 1 0 480.07 96zM248 268a12 12 0 0 1-12 12h-52v52a12 12 0 0 1-12 12h-24a12 12 0 0 1-12-12v-52H84a12 12 0 0 1-12-12v-24a12 12 0 0 1 12-12h52v-52a12 12 0 0 1 12-12h24a12 12 0 0 1 12 12v52h52a12 12 0 0 1 12 12zm216 76a40 40 0 1 1 40-40 40 40 0 0 1-40 40zm64-96a40 40 0 1 1 40-40 40 40 0 0 1-40 40z";
interface Drawn {
  name: string;
  is: (title: string) => boolean;
  ground: string;
  /** Auf einer Fläche von 128 mal 128. */
  drawing: string;
}
/** Was Heimspiel selbst anlegt, hat kein Bild, das man holen könnte. */
const DRAWN: Drawn[] = [
  { name: "youtube", is: (t) => YOUTUBE.test(t), ground: "#ff0033", drawing: '<path fill="#fff" d="M48 36v56l46-28z"/>' },
  {
    name: "netflix",
    is: (t) => NETFLIX.test(t),
    ground: "#141414",
    drawing:
      '<path transform="translate(16 16) scale(4)" fill="#e50914" d="m5.398 0 8.348 23.602c2.346.059 4.856.398 4.856.398L10.113 0H5.398zm8.489 0v9.172l4.715 13.33V0h-4.715zM5.398 1.5V24c1.873-.225 2.81-.312 4.715-.398V14.83L5.398 1.5z"/>',
  },
  {
    name: "prime",
    is: (t) => PRIME.test(t),
    ground: "#1a98ff",
    drawing: '<g fill="#fff" font-family="sans-serif" font-weight="700" font-size="35" text-anchor="middle"><text x="64" y="58">prime</text><text x="64" y="92">video</text></g>',
  },
  { name: "konsolenspiel", is: (t) => t === ROM_LAUNCHER, ground: "#ff6a1f", drawing: `<path transform="translate(16 25.6) scale(.15)" fill="#fff" d="${GAMEPAD}"/>` },
];

const tileOf = ({ ground, drawing }: Drawn) => svg(SIZE, SIZE, `<rect width="128" height="128" rx="26" fill="${ground}"/>${drawing}`);

/** Steams Bildarten, die ein Eintrag braucht: hoch, groß hinter der Spieleseite und breit. `x` ist die Mitte des Zeichens. */
const SHEETS = [
  { type: 0, width: 600, height: 900, x: 300, sign: 400, has: (app: any) => appStore.GetCustomVerticalCapsuleURLs(app) },
  { type: 1, width: 1920, height: 620, x: 1480, sign: 420, has: (app: any) => appStore.GetCustomHeroImageURLs(app) },
  { type: 3, width: 920, height: 430, x: 460, sign: 300, has: (app: any) => appStore.GetCustomLandcapeImageURLs(app) },
];

async function load(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
function paint(img: HTMLImageElement, width: number, height: number, from: [x: number, y: number, width: number, height: number]): string {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d")!;
  pen.imageSmoothingQuality = "high";
  pen.drawImage(img, ...from, 0, 0, width, height);
  return canvas.toDataURL("image/png").split(",")[1];
}

/** Zeichnet die Cover der Streaming-Seiten. Steam zeigt sonst nur blaue Kacheln; selbst gewählte Bilder bleiben. */
export async function giveCovers() {
  for (const app of ownShortcuts()) {
    const drawn = DRAWN.find((d) => d.is(app.display_name ?? ""));
    // Der Starteintrag der Konsolenspiele bekommt bei jedem Start die Bilder des Spiels.
    if (!drawn || app.display_name === ROM_LAUNCHER) continue;
    for (const { type, width, height, x, sign, has } of SHEETS) {
      if (has(app)?.length) continue;
      const shade = '<defs><radialGradient id="g" cy=".4" r=".9"><stop stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-opacity=".35"/></radialGradient></defs>';
      const body = `${shade}<rect width="100%" height="100%" fill="${drawn.ground}"/><rect width="100%" height="100%" fill="url(#g)"/><g transform="translate(${x - sign / 2} ${(height - sign) / 2}) scale(${sign / 128})">${drawn.drawing}</g>`;
      await SteamClient.Apps.SetCustomArtworkForApp(app.appid, paint(await load(svg(width, height, body)), width, height, [0, 0, width, height]), "png", type);
    }
  }
}

/** Passt ein Bild in ein Quadrat ein; von hohen Covern bleibt der obere Teil, dort steht meist der Titel. */
async function small(url: string): Promise<string> {
  const img = await load(url);
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  return paint(img, SIZE, SIZE, [(img.naturalWidth - side) / 2, 0, side, side]);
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
      const pic = drawn ? null : await api.source(game!.id, game!.cover);
      if (!drawn && !pic) continue;
      SteamClient.Apps.SetShortcutIcon(app.appid, await api.save(drawn?.name ?? game!.id, await small(pic ? `data:${pic.type};base64,${pic.data}` : tileOf(drawn!))));
    } catch (e) {
      console.warn(`[heimspiel] Symbol für ${app.display_name}`, e);
    }
  }
}
