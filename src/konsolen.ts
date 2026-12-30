// Konsolenspiele aus ES-DE. Steam kennt sie nicht; gestartet wird immer über denselben einen Steam-Eintrag.
import { callable, toaster } from "@decky/api";
import { Navigation, Router } from "@decky/ui";
import { useEffect, useState } from "react";

import type { Info } from "./info";
import { ROM_LAUNCHER, type App, getApp, lastPlayed, play } from "./steam";

declare const SteamClient: any;
declare const appStore: any;

export interface Console {
  id: string;
  label: string;
  count: number;
  /** Übliches Seitenverhältnis der Cover. */
  ratio: number;
  art: string | null;
  text?: string;
  year?: string;
  maker?: string;
  color?: string;
  /** Eigene Sammlung statt Konsole; das Bild sagt dann nicht, was es ist. */
  group?: boolean;
}
export interface Rom {
  system: string;
  path: string;
  name: string;
  favorite?: boolean;
  last?: number;
}
interface RomDetails {
  text: string;
  developer: string;
  publisher: string;
  genre: string;
  players: string;
  release: string | 0;
  rating: number;
  emulator: string;
  seconds: number;
  media: string[];
}
/** So sehen Einträge aus, die nicht aus Steam kommen, sich im Raster aber gleich verhalten. */
export interface Own {
  covers: string[];
  heroes: string[];
  logos: string[];
  status: string;
  action: string;
  badge?: string;
  text?: string;
  /** Farbe der Kachel einer Konsole. */
  color?: string;
  direct: boolean;
  /** Steht vor dem Alphabet: zuletzt gespielt oder Favorit. */
  front?: boolean;
  /** Unterscheidet gleichnamige Spiele, etwa „Europe“. */
  note?: string;
  info?: () => Promise<Info>;
  /** Hintergrundbilder einer Konsole. */
  scenes?: () => Promise<string[]>;
  open: () => void;
  play: () => void;
}

const api = {
  base: callable<[], string>("media_url"),
  consoles: callable<[cached: boolean], { consoles: Console[]; error?: string }>("consoles"),
  games: callable<[id: string], { games: Rom[]; error?: string }>("console_games"),
  scenes: callable<[id: string], Rom[]>("console_scenes"),
  details: callable<[system: string, path: string], { result?: RomDetails; error?: string }>("console_details"),
  favorite: callable<[system: string, path: string, on: boolean], void>("console_favorite"),
  launch: callable<[system: string, path: string], { error?: string; script?: string; art?: Record<string, { data: string; type: string }> }>("console_launch"),
};

const SHORTCUT = 1073741824;
const ART_TYPES: Record<string, number> = { cover: 0, hero: 1, logo: 2 };
const FIRST_ID = -1_000_000;

let base = "";
let consoles: Console[] = [];
let error: string | undefined;
let running: string | undefined;
let loading = false;
/** Bis die Konsolen zum ersten Mal gelesen sind. */
let waiting = true;
let version = 0;
const roms = new Map<string, Rom[]>();
const listeners = new Set<() => void>();
const changed = () => {
  version += 1;
  listeners.forEach((l) => l());
};

/** Zeichnet neu, wenn sich an Konsolen oder ihren Spielen etwas ändert. */
export function useKonsolen() {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return { consoles, error, version, waiting: waiting && !consoles.length };
}
export const allConsoles = () => consoles;

/** Erst die gemerkte Liste, dann die frische: das erste Lesen vom Server kann dauern. */
export async function loadConsoles() {
  if (loading || Router.MainRunningApp) return;
  loading = true;
  try {
    if (!base) base = await api.base();
    for (const cached of consoles.length ? [false] : [true, false]) {
      const next = await api.consoles(cached);
      error = next.error;
      if (next.consoles.length && JSON.stringify(next.consoles) !== JSON.stringify(consoles)) consoles = next.consoles;
      changed();
    }
  } catch (e) {
    console.error("[heimspiel] Konsolen", e);
  } finally {
    loading = false;
    waiting = false;
    changed();
  }
}

export async function loadRoms(id: string) {
  const next = await api.games(id);
  if (next.error) error = next.error;
  else if (JSON.stringify(next.games) !== JSON.stringify(roms.get(id))) roms.set(id, next.games);
  else return;
  changed();
}

const ids = new Map<string, number>();
function idFor(key: string): number {
  let id = ids.get(key);
  if (!id) ids.set(key, (id = FIRST_ID - ids.size));
  return id;
}
const romKey = (r: Rom) => `${r.system}/${r.path}`;
const media = (kind: string, r: Rom) => `${base}/${kind}/${r.system}/${encodeURIComponent(r.path.replace(/\.[^./]*$/, ""))}`;
const pseudo = (key: string, name: string, own: Own): App => ({ appid: idFor(key), display_name: name, app_type: 0, installed: true, own });

/** Merkt sich, welche Konsole und welches Spiel offen ist; Steams Adressen vertragen keine Dateinamen. */
export const place: { console?: string; rom?: Rom } = {};
export const CONSOLE_ROUTE = "/heimspiel/konsole";
export const ROM_ROUTE = "/heimspiel/konsolenspiel";

export const isRomRunning = (r: Rom) => running === romKey(r) && Router.MainRunningApp?.display_name === ROM_LAUNCHER;

export function consoleApps(): App[] {
  return consoles.map((c) =>
    pseudo(`konsole:${c.id}`, c.label, {
      covers: c.art ? [`${base}/art/${c.art}`] : [],
      heroes: [],
      logos: [],
      status: [`${c.count.toLocaleString("de-DE")} Spiele`, c.maker, c.year].filter(Boolean).join("  ·  "),
      action: "Öffnen",
      text: c.text,
      color: c.color ?? "#5a5560",
      badge: c.group ? c.label : undefined,
      direct: true,
      scenes: async () => (await api.scenes(c.id)).map((r) => media("wide", r)),
      open: () => openConsole(c.id),
      play: () => openConsole(c.id),
    }),
  );
}
function openConsole(id: string) {
  place.console = id;
  Navigation.Navigate(CONSOLE_ROUTE);
}

export function romApp(r: Rom, note?: string): App {
  return pseudo(romKey(r), r.name, {
    covers: [media("mini", r), media("miximages", r)],
    heroes: [media("fanart", r), media("screenshots", r), media("titlescreens", r)],
    logos: [media("marquees", r)],
    status: lastPlayed(r.last ?? 0),
    action: isRomRunning(r) ? "Fortsetzen" : "Spielen",
    badge: r.favorite ? "★" : undefined,
    front: !!r.last || r.favorite,
    note,
    info: async () => (await romInfo(r)).info,
    direct: false,
    open: () => {
      place.rom = r;
      Navigation.Navigate(ROM_ROUTE);
    },
    play: () => void launchRom(r),
  });
}

export type RomSort = "favorites" | "name";
const byName = (a: Rom, b: Rom) => a.name.localeCompare(b.name, "de", { sensitivity: "base", numeric: true });
/** Zuletzt gespielte zuerst, dann Favoriten, dann der Rest; oder alles nach Namen. */
export function romApps(id: string, sort: RomSort): App[] | undefined {
  const list = roms.get(id);
  if (!list) return undefined;
  const names = new Map<string, number>();
  for (const r of list) names.set(r.name, (names.get(r.name) ?? 0) + 1);
  const noteOf = (r: Rom) => (names.get(r.name)! > 1 ? /\(([^)]+)\)/.exec(r.path)?.[1] ?? r.path.replace(/^.*\/|\.[^.]*$/g, "") : undefined);
  const rank = (r: Rom) => (r.last ? 0 : r.favorite ? 1 : 2);
  return [...list].sort(sort === "name" ? byName : (a, b) => rank(a) - rank(b) || (b.last ?? 0) - (a.last ?? 0) || byName(a, b)).map((r) => romApp(r, noteOf(r)));
}

export async function setRomFavorite(r: Rom, on: boolean) {
  await api.favorite(r.system, r.path, on);
  r.favorite = on;
  changed();
}

export async function romInfo(r: Rom): Promise<{ info: Info; seconds: number }> {
  const { result: d, error: problem } = await api.details(r.system, r.path);
  if (!d) throw new Error(problem);
  const has = (kind: string) => d.media.includes(kind);
  const release = d.release ? new Date(`${d.release.slice(0, 4)}-${d.release.slice(4, 6)}-${d.release.slice(6, 8)}T12:00`) : undefined;
  const pictures = ["screenshots", "titlescreens", "fanart", "backcovers", "physicalmedia"].filter(has).map((k) => ({ small: media(k, r), full: media(k, r) }));
  return {
    seconds: d.seconds,
    info: {
      text: d.text,
      // Kurze Texte stehen oben schon ganz.
      about: d.text.length > 220 ? d.text.split(/\n+/).filter(Boolean).map((text) => ({ kind: "text", text })) : [],
      tags: d.genre.split(/\s*[/,]\s*/).filter((t, i, all) => t && all.indexOf(t) === i),
      developer: d.developer,
      publisher: d.publisher,
      release: release && !Number.isNaN(release.getTime()) ? release.toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" }) : "",
      languages: "",
      shots: pictures,
      trailers: has("videos") ? [{ name: r.name, thumb: media(has("screenshots") ? "screenshots" : "covers", r), manifest: media("videos", r), direct: true }] : [],
      score: d.rating ? { value: `${Math.round(d.rating * 100)} %`, label: "Bewertung", percent: d.rating * 100 } : undefined,
      features: d.players ? [d.players === "1" ? "1 Spieler" : `${d.players} Spieler`] : [],
      emulator: d.emulator,
      notes: [],
      devices: [],
      minimum: [],
      recommended: [],
    },
  };
}

const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

async function launcher(script: string): Promise<App> {
  const found = [...appStore.allApps].find((a: any) => a.app_type === SHORTCUT && a.display_name === ROM_LAUNCHER);
  let appid: number | undefined = found?.appid;
  if (!appid) {
    appid = (await SteamClient.Apps.AddShortcut(ROM_LAUNCHER, '"/usr/bin/python3"', '"/usr/bin/"', script)) as number;
    SteamClient.Apps.SetShortcutName(appid, ROM_LAUNCHER);
  }
  SteamClient.Apps.SetShortcutLaunchOptions(appid, script);
  for (let i = 0; i < 20; i++) {
    const app = getApp(appid);
    if (app?.display_name === ROM_LAUNCHER) return app;
    await wait(150);
  }
  throw new Error("Steam hat den Starteintrag nicht angelegt");
}

export async function launchRom(r: Rom) {
  const now = Router.MainRunningApp;
  if (now) {
    if (isRomRunning(r)) play(getApp(Number(now.appid))!);
    else toaster.toast({ title: "Es läuft schon ein Spiel", body: `Beende zuerst ${now.display_name}` });
    return;
  }
  try {
    const job = await api.launch(r.system, r.path);
    if (job.error || !job.script) throw new Error(job.error);
    const app = await launcher(job.script);
    // Steams Startbild zeigt so das richtige Spiel.
    for (const [kind, pic] of Object.entries(job.art ?? {})) await SteamClient.Apps.SetCustomArtworkForApp(app.appid, pic.data, pic.type, ART_TYPES[kind]);
    running = romKey(r);
    place.rom = r;
    r.last = Math.floor(Date.now() / 1000);
    play(app);
    changed();
  } catch (e) {
    console.error("[heimspiel] Konsolenspiel", e);
    toaster.toast({ title: `${r.name} startet nicht`, body: e instanceof Error ? e.message : String(e) });
  }
}

const START_DELAY_MS = 9000;
let timer = 0;
export const startKonsolen = () => void (timer = window.setTimeout(() => void loadConsoles(), START_DELAY_MS));
export const stopKonsolen = () => window.clearTimeout(timer);
