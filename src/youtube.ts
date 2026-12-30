// YouTube über VacuumTube (Flathub), die Fernseh-Oberfläche für den Controller: ein eigener Steam-Eintrag, geöffnet aus der Leiste.
import { callable } from "@decky/api";

import { YOUTUBE } from "./steam";

declare const SteamClient: any;
declare const appStore: any;

const installed = callable<[], boolean>("youtube_installed");
const NAME = "YouTube";
const OPTIONS = "run --user rocks.shy.VacuumTube --fullscreen --lang=de";
/** So lange braucht Steam nach dem Hochfahren, bis alle Einträge da sind; vorher legte man doppelte an. */
const SETTLE_MS = 20_000;
let timer: number | undefined;

async function sync() {
  const there = [...appStore.allApps].some((a: any) => a.app_type === 1073741824 && YOUTUBE.test(a.display_name));
  if (there || !(await installed())) return;
  const appid: number = await SteamClient.Apps.AddShortcut(NAME, '"/usr/bin/flatpak"', '"/usr/bin/"', OPTIONS);
  if (!appid) throw new Error("Steam hat keinen Eintrag angelegt");
  SteamClient.Apps.SetShortcutName(appid, NAME);
  SteamClient.Apps.SetShortcutLaunchOptions(appid, OPTIONS);
  // Spiele rechnet Steam von sich aus auf 1080p hoch; Videos sollen jeden Bildpunkt nutzen.
  SteamClient.Apps.SetAppResolutionOverride(appid, "Native");
}

export function startYoutube() {
  timer = window.setTimeout(() => sync().catch((e) => console.error("[heimspiel] YouTube", e)), SETTLE_MS);
}
export const stopYoutube = () => window.clearTimeout(timer);
