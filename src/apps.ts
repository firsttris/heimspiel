// Streaming-Seiten neben den Reitern: YouTube, Netflix und Prime Video, je ein eigener Steam-Eintrag. Sie laufen in Brave,
// bedient von unserer Erweiterung (browser/, py/netz.py).
import { callable } from "@decky/api";
import { useEffect, useState } from "react";

import { ownShortcuts } from "./eintraege";
import { giveCovers, giveIcons } from "./symbole";
import { type App, NETFLIX, PRIME, ROM_LAUNCHER, YOUTUBE, play } from "./steam";

declare const SteamClient: any;
declare const collectionStore: any;
declare const SteamUIStore: any;
declare const controllerConfiguratorStore: any;

const apps = callable<[], { name: string; exe: string; options: string }[]>("apps");
/** So lange braucht Steam nach dem Hochfahren, bis alle Einträge da sind; vorher legte man doppelte an. */
const SETTLE_MS = 20_000;
/** So lange wartet der Start höchstens auf Steams Liste der Belegungen. */
const LAYOUT_MS = 2000;
const SHOWN_MS = 1500;
const WATCH_MS = 1500;
const OURS = [YOUTUBE, NETFLIX, PRIME];
let timer: number | undefined;
let watch: number | undefined;
const isOurs = (name: string) => OURS.some((ours) => ours.test(name));

const listeners = new Set<() => void>();
/** Zeichnet neu, sobald die Einträge für die Leiste da sind. */
export function useApps() {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
}

async function sync() {
  const wanted = await apps();
  const find = (name: string) => ownShortcuts().find((a) => a.display_name?.toLowerCase() === name.toLowerCase());
  const complete = wanted.every(({ name }) => find(name));
  for (const { name, exe, options } of wanted) {
    const known = find(name);
    const appid: number = known?.appid ?? (await SteamClient.Apps.AddShortcut(name, `"${exe}"`, '"/usr/bin/"', options));
    if (!appid) throw new Error("Steam hat keinen Eintrag angelegt");
    // Ältere Einträge öffneten noch ein anderes Programm.
    SteamClient.Apps.SetShortcutExe(appid, `"${exe}"`);
    SteamClient.Apps.SetShortcutName(appid, name);
    SteamClient.Apps.SetShortcutLaunchOptions(appid, options);
    // Spiele rechnet Steam von sich aus auf 1080p hoch; Videos sollen jeden Bildpunkt nutzen.
    SteamClient.Apps.SetAppResolutionOverride(appid, "Native");
  }
  if (!complete) {
    // Steam führt neue Einträge erst einen Moment später in der Bibliothek.
    await new Promise((done) => window.setTimeout(done, SHOWN_MS));
    listeners.forEach((l) => l());
  }
  // In Steams eigener Liste ist der Starteintrag der Konsolenspiele nur im Weg; starten lässt er sich auch versteckt.
  const launcher = ownShortcuts().find((a) => a.display_name === ROM_LAUNCHER);
  if (launcher && !collectionStore.BIsHidden(launcher.appid)) collectionStore.SetAppsAsHidden([launcher.appid], true);
  await giveIcons(new Map());
  await giveCovers();
}

/** Der neue Steam Controller hat keine eigenen Vorlagen, für ihn gelten die des Steam Decks. */
const STEAM_CONTROLLER = 10;
const STEAM_DECK = 4;

/**
 * Bei bekannten Namen wie Netflix gibt Steam dem Controller von sich aus Tasten für einen Webbrowser, hoch und runter
 * scrollen dann nur. Unsere Erweiterung erwartet ein Gamepad. Wer selbst eine andere Belegung gewählt hat, behält sie.
 */
async function useGamepad(appid: number) {
  const store = controllerConfiguratorStore;
  for (const { nControllerIndex: index, eControllerType: type } of store.m_controllerList ?? []) {
    const now = await SteamClient.Input.GetConfigForAppAndController(appid, index);
    if (!/^default:|_webbrowser\.vdf$/.test(now?.URL ?? "")) continue;
    store.QueryConfigsForApp(appid, index);
    const from = type === STEAM_CONTROLLER ? STEAM_DECK : type;
    const until = Date.now() + LAYOUT_MS;
    let pad: any;
    while (!pad && Date.now() < until) {
      await new Promise((done) => window.setTimeout(done, 100));
      const all = (store.m_mapAppConfigs.get(appid) ?? []).filter((c: any) => c.nControllerType === from);
      pad = all.find((c: any) => /^template:.*_gamepad_joystick\.vdf$/.test(c.URL)) ?? all.find((c: any) => /^template:.*_gamepad_fps\.vdf$/.test(c.URL));
    }
    if (pad) store.SetActiveConfigForApp(appid, index, pad.URL, false);
  }
}

/** Öffnet ein Programm aus der Leiste. */
export async function openApp(app: App) {
  // biome-ignore lint/correctness/useHookAtTopLevel: kein Hook, stellt nur Steams Controllerbelegung ein
  if (isOurs(app.display_name)) await useGamepad(app.appid).catch((e) => console.warn("[heimspiel] Belegung", e));
  play(app);
}

export function startApps() {
  timer = window.setTimeout(() => sync().catch((e) => console.error("[heimspiel] Programme", e)), SETTLE_MS);
  // Auch ein Controller, der erst beim Schauen dazukommt, soll gehen. Steam meldet neue nicht, also nachsehen.
  let known = "";
  watch = window.setInterval(() => {
    const app = SteamUIStore.RunningApps.find((a: any) => isOurs(a.display_name));
    const now = app ? [app.appid, ...controllerConfiguratorStore.m_controllerList.map((c: any) => `${c.nControllerIndex}:${c.eControllerType}`)].join() : "";
    if (now === known) return;
    known = now;
    // biome-ignore lint/correctness/useHookAtTopLevel: kein Hook, stellt nur Steams Controllerbelegung ein
    if (app) void useGamepad(app.appid).catch((e) => console.warn("[heimspiel] Belegung", e));
  }, WATCH_MS);
}
export function stopApps() {
  window.clearTimeout(timer);
  window.clearInterval(watch);
}
