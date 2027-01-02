// Konsolenspiele aus ES-DE. Steam kennt sie nicht; gestartet wird immer über denselben einen Steam-Eintrag.
import { callable } from "@decky/api";
import { Navigation, Router } from "@decky/ui";
import { useEffect, useState } from "react";

import type { Inside } from "./Regal";
import type { Info } from "./info";
import type { Exhibit } from "./regal/types";
import { type Shelved, consoleCase } from "./cases";
import { type Job, isJobRunning, startJob } from "./start";
import { type App, ago, lastPlayed } from "./steam";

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
  /** In Prozent. */
  rating?: number;
  year?: string;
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
  /** Hintergrund für ein Cover, das nicht ins hochkante Format passt; es wird dann ganz gezeigt. */
  tile?: string;
  /** Steht auf der Kachel, wenn das Bild den Titel nicht zeigt. */
  caption?: string;
  direct: boolean;
  favorite?: boolean;
  setFavorite?: (on: boolean) => Promise<void>;
  /** Steht vor dem Alphabet: zuletzt gespielt oder Favorit. */
  front?: boolean;
  /** Gruppe zum Springen statt des Anfangsbuchstabens, etwa ein Jahr. */
  group?: string;
  /** Unterscheidet gleichnamige Spiele, etwa „Europe“. */
  note?: string;
  /** Angefangen: wie weit, von 0 bis 1. */
  progress?: number;
  /** Zu Ende gesehen. */
  seen?: boolean;
  info?: () => Promise<Info>;
  /** Die Hülle im Regal; ohne sie gibt es diese Ansicht nicht. Cover kommen sonst aus `covers`. */
  shelf?: () => Shelved;
  /** Was in der Hülle steckt, etwa die Staffeln einer Serie. Spiele haben es von allein, siehe innen.ts. */
  inside?: () => Promise<Inside>;
  /** Das Konsolenspiel, zu dem der Eintrag gehört. */
  rom?: Rom;
  /** Modell für die Vitrine. */
  exhibit?: Exhibit;
  /** Was auf einer Konsole zuletzt lief. */
  recent?: string;
  /** Erscheinungsjahr einer Konsole. */
  year?: number;
  /** Hintergrundbilder einer Konsole. */
  scenes?: () => Promise<string[]>;
  open: () => void;
  play: () => void;
  /** Lädt schon vorher, was beim Öffnen gebraucht wird. */
  load?: () => Promise<unknown>;
}

const api = {
  base: callable<[], string>("media_url"),
  consoles: callable<[cached: boolean], { consoles: Console[]; error?: string }>("consoles"),
  mine: callable<[cached: boolean], Rom[]>("console_mine"),
  games: callable<[id: string], { games: Rom[]; error?: string }>("console_games"),
  scenes: callable<[id: string], Rom[]>("console_scenes"),
  search: callable<[text: string], { result?: { games: Rom[]; count: number }; error?: string }>("console_search"),
  same: callable<[name: string], { result?: (Rom & { console: string }) | null; error?: string }>("console_same"),
  details: callable<[system: string, path: string], { result?: RomDetails; error?: string }>("console_details"),
  favorite: callable<[system: string, path: string, on: boolean], void>("console_favorite"),
  launch: callable<[system: string, path: string], Job>("console_launch"),
};

const FIRST_ID = -1_000_000;

let base = "";
/** Adresse des kleinen Servers auf diesem Gerät (py/medien.py). */
export const mediaBase = async () => (base ||= await api.base());
let consoles: Console[] = [];
let error: string | undefined;
let loading = false;
/** Bis die Konsolen zum ersten Mal gelesen sind. */
let waiting = true;
/** Ob wenigstens die gemerkten Listen da sind. */
let ready = false;
let version = 0;
const roms = new Map<string, Rom[]>();
/** Zuletzt gespielte Spiele und Favoriten aller Konsolen. */
let mine: Rom[] = [];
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
  return { consoles, error, version, ready, waiting: waiting && !consoles.length };
}
export const allConsoles = () => consoles;

/** Erst die gemerkte Liste, dann die frische: das erste Lesen vom Server kann dauern. Während eines Spiels bleibt der Server in Ruhe. */
export async function loadConsoles(fresh = true) {
  const rounds = [...(ready ? [] : [true]), ...(fresh && !Router.MainRunningApp ? [false] : [])];
  if (loading || !rounds.length) return;
  loading = true;
  try {
    if (!base) base = await api.base();
    for (const cached of rounds) {
      const next = await api.consoles(cached);
      error = next.error;
      if (next.consoles.length && JSON.stringify(next.consoles) !== JSON.stringify(consoles)) consoles = next.consoles;
      const own = await api.mine(cached);
      if (JSON.stringify(own) !== JSON.stringify(mine)) mine = own;
      ready = true;
      if (!cached) waiting = false;
      changed();
    }
  } catch (e) {
    console.error("[heimspiel] Konsolen", e);
  } finally {
    loading = false;
    ready = true;
    if (rounds.includes(false)) waiting = false;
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
export const pseudo = (key: string, name: string, own: Own, last?: number): App => ({ appid: idFor(key), display_name: name, app_type: 0, installed: true, own, rt_last_time_played: last });

/** Merkt sich, welche Konsole und welches Spiel offen ist; Steams Adressen vertragen keine Dateinamen. */
export const place: { console?: string; rom?: Rom } = {};
export const CONSOLE_ROUTE = "/heimspiel/konsole";
export const ROM_ROUTE = "/heimspiel/konsolenspiel";

export const isRomRunning = (r: Rom) => isJobRunning(romKey(r));

/** In dieser Reihenfolge stehen sie in der Vitrine, danach der Rest. */
export const MAKERS = ["Nintendo", "Sega", "Sony"];
/** Konsolen mit eigenem Modell (tools/regal/konsolen); dahinter ES-DEs andere Kürzel für dasselbe Gerät. */
const MODELS = Object.fromEntries(
  [
    "3do",
    "dos pc",
    "dreamcast",
    "fbneo fba",
    "gamegear",
    "gb",
    "gba",
    "gbc",
    "gc",
    "genesis megadrive megadrivejp",
    "mame arcade consolearcade",
    "mastersystem mark3",
    "n3ds",
    "n64",
    "nds",
    "nes famicom",
    "ps2",
    "ps3",
    "psp",
    "psx",
    "saturn saturnjp",
    "sega32x sega32xjp sega32xna",
    "segacd megacd megacdjp",
    "snes snesna sfc",
    "switch",
    "switch2",
    "wii",
    "wiiu",
  ]
    .map((x) => x.split(" "))
    .flatMap((all) => all.map((id) => [id, all[0]])),
) as Record<string, string | undefined>;
/** Konsolen, neben denen ihr Controller steht (tools/regal/controller); die übrigen haben ihn schon am Gerät. */
const PADS: Record<string, string | undefined> = {
  ...Object.fromEntries("nes snes n64 gc wii mastersystem genesis saturn dreamcast psx ps2 ps3 3do".split(" ").map((id) => [id, id])),
  sega32x: "genesis",
  segacd: "genesis",
};
/** Was auf dem Messingschild steht, so kurz wie auf dem Gerät. */
const SIGNS: Record<string, string | undefined> = {
  "3do": "3DO",
  dos: "MS-DOS",
  dreamcast: "Dreamcast",
  gamegear: "Game Gear",
  gb: "Game Boy",
  gba: "Game Boy Advance",
  gbc: "Game Boy Color",
  gc: "GameCube",
  genesis: "Mega Drive",
  mastersystem: "Master System",
  n3ds: "Nintendo 3DS",
  n64: "Nintendo 64",
  nds: "Nintendo DS",
  nes: "NES",
  ps2: "PlayStation 2",
  ps3: "PlayStation 3",
  psp: "PSP",
  psx: "PlayStation",
  saturn: "Saturn",
  sega32x: "32X",
  segacd: "Sega CD",
  snes: "Super Nintendo",
  switch: "Switch",
  switch2: "Switch 2",
  wii: "Wii",
  wiiu: "Wii U",
};
const signOf = (c: { label: string; maker?: string; group?: boolean }, model?: string) => (!c.group && SIGNS[model ?? ""]) || c.label.replace(/\s*\(.*?\)/g, "").replace(c.maker ? `${c.maker} ` : "", "");
/** Die Konsolen mit kurzem Namen, nach Hersteller geordnet; Sammlungen und der Rest am Ende. */
export function shortConsoles(): { id: string; label: string }[] {
  const maker = (c: Console) => (MAKERS.findIndex((m) => m === c.maker) + MAKERS.length + 1) % (MAKERS.length + 1);
  return [...consoles].sort((a, b) => Number(!!a.group) - Number(!!b.group) || maker(a) - maker(b) || Number(a.year ?? 0) - Number(b.year ?? 0)).map((c) => ({ id: c.id, label: c.id === "mame" ? "MAME" : signOf(c, MODELS[c.id]) }));
}
export function consoleApps(): App[] {
  const latest = new Map<string, Rom>();
  for (const r of mine) if (r.last && r.last > (latest.get(r.system)?.last ?? 0)) latest.set(r.system, r);
  const recent = (r?: Rom) => r && `Zuletzt gespielt: ${r.name}, ${ago(r.last!)}`;
  return consoles.map((c) => {
    const model = MODELS[c.group && c.art ? c.art : c.id];
    return pseudo(`konsole:${c.id}`, c.label, {
      covers: c.art ? [`${base}/art/${c.art}`] : [],
      heroes: [],
      logos: [],
      status: [`${c.count.toLocaleString("de-DE")} Spiele`, c.maker, c.year].filter(Boolean).join("  ·  "),
      action: "Öffnen",
      text: c.text,
      recent: recent(latest.get(c.id)),
      color: c.color ?? "#5a5560",
      badge: c.group ? c.label : undefined,
      direct: true,
      exhibit: {
        model,
        pad: model && PADS[model],
        logo: c.art ? `${base}/schrift/${c.art}` : undefined,
        picture: c.art ? [`${base}/art/${c.art}`] : [],
        color: c.color,
        label: c.group || !c.art ? c.label : undefined,
        group: MAKERS.find((m) => m === c.maker) ?? "Weitere",
        sign: signOf(c, model),
      },
      year: Number(c.year) || undefined,
      scenes: async () => (await api.scenes(c.id)).map((r) => media("wide", r)),
      open: () => openConsole(c.id),
      play: () => openConsole(c.id),
      load: () => loadRoms(c.id),
    });
  });
}
function openConsole(id: string) {
  place.console = id;
  Navigation.Navigate(CONSOLE_ROUTE);
}

/** Kurze Namen für das Schild am Cover, nach ES-DEs Kürzeln. */
const SHORT: Record<string, string> = {
  arcade: "Arcade",
  consolearcade: "Arcade",
  dreamcast: "Dreamcast",
  fba: "Arcade",
  fbneo: "Arcade",
  gamegear: "Game Gear",
  gb: "Game Boy",
  gc: "GameCube",
  genesis: "Mega Drive",
  mame: "Arcade",
  mastersystem: "Master System",
  megadrive: "Mega Drive",
  n3ds: "3DS",
  nds: "DS",
  neogeo: "Neo Geo",
  ps2: "PS2",
  psvita: "PS Vita",
  psx: "PS1",
  saturn: "Saturn",
  sega32x: "32X",
  segacd: "Sega CD",
  switch: "Switch",
  switch2: "Switch 2",
  wii: "Wii",
  wiiu: "Wii U",
  xbox: "Xbox",
  xbox360: "Xbox 360",
};
/** Breite der üblichen hochkanten Cover, mit Spielraum fürs Beschneiden. */
const UPRIGHT = { min: 0.6, max: 0.76 };

/** `mixed`: steht neben Spielen anderer Konsolen und muss zeigen, woher es kommt. */
export function romApp(r: Rom, note?: string, mixed = false): App {
  const from = mixed ? consoles.find((c) => c.id === r.system) : undefined;
  return pseudo(
    romKey(r),
    r.name,
    {
      covers: [media("mini", r), media("miximages", r)],
      heroes: [media("fanart", r), media("screenshots", r), media("titlescreens", r)],
      logos: [media("marquees", r)],
      status: lastPlayed(r.last ?? 0),
      action: isRomRunning(r) ? "Fortsetzen" : "Spielen",
      badge: mixed ? (SHORT[r.system] ?? r.system.toUpperCase()) : undefined,
      favorite: r.favorite,
      setFavorite: (on) => setRomFavorite(r, on),
      tile: from && (from.ratio < UPRIGHT.min || from.ratio > UPRIGHT.max) ? (from.color ?? "#5a5560") : undefined,
      front: !!r.last || r.favorite,
      note,
      info: async () => (await romInfo(r)).info,
      shelf: () => {
        const c = consoles.find((x) => x.id === r.system);
        const player = { model: MODELS[r.system], logo: c?.art ? `${base}/schrift/${c.art}` : undefined };
        return { player, case: consoleCase(r.system, r.name, c?.ratio ?? 0.71, c?.color), large: [media("covers", r), media("miximages", r)], rating: r.rating ? String(r.rating) : undefined, year: r.year, facts: note ? [note] : [] };
      },
      direct: false,
      rom: r,
      open: () => {
        place.rom = r;
        Navigation.Navigate(ROM_ROUTE);
      },
      play: () => void launchRom(r),
    },
    r.last,
  );
}

export type RomSort = "favorites" | "name";
const byName = (a: Rom, b: Rom) => a.name.localeCompare(b.name, "de", { sensitivity: "base", numeric: true });
/** Womit sich gleichnamige Spiele derselben Konsole unterscheiden lassen. */
function notes(list: Rom[]) {
  const key = (r: Rom) => `${r.system}/${r.name}`;
  const names = new Map<string, number>();
  for (const r of list) names.set(key(r), (names.get(key(r)) ?? 0) + 1);
  return (r: Rom) => (names.get(key(r))! > 1 ? (/\(([^)]+)\)/.exec(r.path)?.[1] ?? r.path.replace(/^.*\/|\.[^.]*$/g, "")) : undefined);
}
/** Spiele aller Konsolen für Zuletzt und Favoriten; `byDate` stellt zuletzt gespielte nach vorn. */
export function myRomApps(which: "recent" | "favorites", byDate: boolean): App[] {
  const list = mine.filter((r) => (which === "recent" ? r.last : r.favorite));
  const noteOf = notes(list);
  return list.sort((a, b) => (byDate ? (b.last ?? 0) - (a.last ?? 0) : 0) || byName(a, b)).map((r) => romApp(r, noteOf(r), true));
}
/** Konsolenspiele zum Suchwort; `count` zählt auch die, die nicht mehr mitkommen. */
export async function searchRoms(text: string): Promise<{ apps: App[]; count: number }> {
  const { result, error: problem } = await api.search(text);
  if (!result) throw new Error(problem);
  if (!base) base = await api.base();
  const noteOf = notes(result.games);
  return { apps: result.games.map((r) => romApp(r, noteOf(r), true)), count: result.count };
}
/** Zuletzt gespielte zuerst, dann Favoriten, dann der Rest; oder alles nach Namen. */
export function romApps(id: string, sort: RomSort): App[] | undefined {
  const list = roms.get(id);
  if (!list) return undefined;
  const noteOf = notes(list);
  const rank = (r: Rom) => (r.last ? 0 : r.favorite ? 1 : 2);
  return [...list].sort(sort === "name" ? byName : (a, b) => rank(a) - rank(b) || (b.last ?? 0) - (a.last ?? 0) || byName(a, b)).map((r) => romApp(r, noteOf(r)));
}

/** Ändert ein Spiel überall, wo es vorkommt; dieselbe Datei steht in mehreren Listen. */
function update(r: Rom, change: Partial<Rom>) {
  if (!mine.some((x) => romKey(x) === romKey(r))) mine.push(r);
  for (const x of new Set([r, ...mine, ...[...roms.values()].flat()])) if (romKey(x) === romKey(r)) Object.assign(x, change);
  changed();
}

export async function setRomFavorite(r: Rom, on: boolean) {
  await api.favorite(r.system, r.path, on);
  update(r, { favorite: on });
}

/** Konsolen mit breitem Bild. */
const WIDE = new Set(["ps3", "psp", "psvita", "switch", "switch2", "wiiu"]);
export async function romInfo(r: Rom): Promise<{ info: Info; seconds: number }> {
  const { result: d, error: problem } = await api.details(r.system, r.path);
  if (!d) throw new Error(problem);
  const has = (kind: string) => d.media.includes(kind);
  const release = d.release ? new Date(`${d.release.slice(0, 4)}-${d.release.slice(4, 6)}-${d.release.slice(6, 8)}T12:00`) : undefined;
  const pictures = ["screenshots", "titlescreens", "fanart", "backcovers", "physicalmedia"].filter(has).map((k) => ({ small: media(k, r), full: media(k, r), back: k === "backcovers", still: k === "screenshots" || k === "titlescreens" }));
  return {
    seconds: d.seconds,
    info: {
      text: d.text,
      // Kurze Texte stehen oben schon ganz.
      about:
        d.text.length > 220
          ? d.text
              .split(/\n+/)
              .filter(Boolean)
              .map((text) => ({ kind: "text", text }))
          : [],
      tags: d.genre.split(/\s*[/,]\s*/).filter((t, i, all) => t && all.indexOf(t) === i),
      developer: d.developer,
      publisher: d.publisher,
      release: release && !Number.isNaN(release.getTime()) ? release.toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" }) : "",
      languages: "",
      shots: pictures,
      square: !WIDE.has(r.system),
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

/** Was ES-DE über dasselbe Spiel auf einer Konsole weiß, für Spiele, die kein Store kennt. */
export async function infoFromConsole(name: string): Promise<Info | undefined> {
  const { result: rom, error: problem } = await api.same(name);
  if (problem) throw new Error(problem);
  if (!rom) return undefined;
  if (!base) base = await api.base();
  const { info } = await romInfo(rom);
  return { ...info, emulator: undefined, hero: media("fanart", rom), notes: [`Angaben von der Fassung für ${rom.console}`] };
}

/** Bewertung und Jahr der Konsolenfassung. */
export async function printFromConsole(name: string): Promise<{ rating?: number; year?: string } | undefined> {
  const { result: rom } = await api.same(name);
  if (!rom) return undefined;
  const { result: d } = await api.details(rom.system, rom.path);
  return d && { rating: d.rating ? Math.round(d.rating * 100) : undefined, year: d.release ? d.release.slice(0, 4) : undefined };
}

export async function launchRom(r: Rom) {
  const starts = await startJob("rom", romKey(r), r.name, () => api.launch(r.system, r.path), { system: r.system });
  if (!starts) return;
  place.rom = r;
  update(r, { last: Math.floor(Date.now() / 1000) });
}

const START_DELAY_MS = 9000;
let timer = 0;
export const startKonsolen = () => void (timer = window.setTimeout(() => void loadConsoles(), START_DELAY_MS));
export const stopKonsolen = () => window.clearTimeout(timer);
