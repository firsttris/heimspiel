// Zugriff auf Steams interne Objekte. Vorgehen angelehnt an decky-ps5-dashboard (MIT, kromossomo).
import { Navigation, Router } from "@decky/ui";

import { type Shelved, gameCase } from "./cases";
import type { Own } from "./konsolen";
import type { FilmSub } from "./filme";
import type { StremioSub } from "./stremio";
import type { MediaSub } from "./rubriken";
import type { TvSub } from "./tv";
import { Entry, SOURCE_NAMES, Source, allEntries, appidOf, entryOf, openStoreGame } from "./laufzeit";
import { printOf, printOfSteam } from "./noten";

export interface App {
  appid: number;
  display_name: string;
  app_type: number;
  installed: boolean;
  gameid?: string;
  rt_last_time_played?: number;
  minutes_playtime_forever?: number;
  per_client_data?: { clientid: string; installed?: boolean; status_percentage?: number }[];
  review_percentage_with_bombs?: number;
  metacritic_score?: number;
  rt_original_release_date?: number;
  rt_steam_release_date?: number;
  store_tag?: Iterable<number>;
  /** Gesetzt bei Store-Spielen aus Laufzeit, die noch nicht installiert sind; Steam kennt sie nicht. */
  store?: Entry;
  /** Gesetzt bei Konsolen und Konsolenspielen. */
  own?: Own;
}

/** Der eine Steam-Eintrag, über den alle Konsolenspiele starten. */
export const ROM_LAUNCHER = "Konsolenspiel";

declare const collectionStore: any;
declare const appStore: any;
declare const SteamClient: any;

const SHORTCUT = 1073741824;
const LOCAL_CLIENT = "0";
const LAUNCH_FROM_LIBRARY = 100;
const CDN = "https://shared.steamstatic.com/store_item_assets/steam/apps";

const LAUFZEIT = /^laufzeit$/i;
const ESDE = /^(es-de|emulationstation)/i;
export const YOUTUBE = /^youtube$/i;
export const NETFLIX = /^netflix$/i;
export const PRIME = /^prime video$/i;

export type ViewId = "start" | "pc" | "consoles" | "films" | "tv" | "radio" | "media";
/** Auswahl innerhalb eines Reiters. */
export type Sub = FilmSub | StremioSub | TvSub | MediaSub | "recent" | "favorites" | "installed" | "steam" | Exclude<Source, "local">;
export type Sort = "recent" | "name";

/** Oben steht, was es ist; die Auswahl daraus steht darunter. */
export const VIEWS: { id: ViewId; label: string }[] = [
  { id: "start", label: "Start" },
  { id: "pc", label: "PC-Spiele" },
  { id: "consoles", label: "Konsolen" },
  { id: "films", label: "Filme & Serien" },
  { id: "tv", label: "Live-TV" },
  { id: "radio", label: "Radio" },
  { id: "media", label: "Mediathek" },
];

/** Start mischt PC- und Konsolenspiele; wer Filme eingerichtet hat, macht dort auch mit Angefangenem weiter. */
export const startSubs = (watching: { id: Sub; label: string }[]): { id: Sub; label: string }[] => [{ id: "recent", label: "Zuletzt gespielt" }, ...watching, { id: "favorites", label: "Favoriten" }];

export const isShortcut = (a: App) => a.app_type === SHORTCUT;
export const isPlayable = (a: App) => a.installed || isShortcut(a);

/** Steam zeigt auch steamfremde Einträge anderer Geräte im Netz; die gehören hier nicht hin. */
function isForeign(a: App): boolean {
  const clients = a.per_client_data;
  if (!isShortcut(a) || !clients || clients.length === 0) return false;
  return !clients.some((c) => String(c.clientid) === LOCAL_CLIENT);
}

function collection(id: string): App[] {
  try {
    return [...(collectionStore.GetCollection(id)?.visibleApps ?? [])].filter((a: App) => !isForeign(a) && !(isShortcut(a) && a.display_name === ROM_LAUNCHER));
  } catch {
    return [];
  }
}

const storeApps = new Map<string, App>();
/** Ein Store-Spiel in der Form, die das Raster kennt. Negative Nummern vergibt Steam nie. */
function storeApp(e: Entry): App {
  let app = storeApps.get(e.key);
  if (!app || app.store !== e) {
    app = { appid: app?.appid ?? -1 - storeApps.size, display_name: e.name, app_type: 0, installed: false, store: e };
    storeApps.set(e.key, app);
  }
  return app;
}

/** Welche Auswahl der Reiter PC-Spiele gerade bietet. */
export function pcSubs(): { id: Sub; label: string }[] {
  const stores = (["epic", "gog", "amazon"] as const).filter((s) => allEntries().some((e) => e.source === s));
  return [{ id: "installed", label: "Installiert" }, { id: "all", label: "Alle" }, { id: "steam", label: "Steam" }, ...stores.map((id) => ({ id, label: SOURCE_NAMES[id] }))];
}

const byName = (a: App, b: App) => a.display_name.localeCompare(b.display_name, "de", { sensitivity: "base" });
export const byRecent = (a: App, b: App) => (b.rt_last_time_played ?? 0) - (a.rt_last_time_played ?? 0) || byName(a, b);

/** Die Spiele, die Steam kennt, und dazu die der Stores. Konsolenspiele kommen woanders her. */
export function appsFor(view: ViewId, sort: Sort, sub: Sub): App[] {
  if (view !== "start" && view !== "pc") return [];
  const order = sort === "name" ? byName : byRecent;
  const list = collection(sub === "favorites" ? "favorite" : "type-games")
    .filter((a) => !isLauncher(a))
    .sort(order);
  if (sub === "recent") return list.filter(isPlayed);
  if (sub === "favorites") return list;
  if (sub === "installed") return list.filter(isPlayable);
  if (sub === "steam") return list.filter((a) => !isShortcut(a));

  const entries = allEntries().filter((e) => sub === "all" || e.source === sub);
  const store = entries
    .filter((e) => !e.gameId)
    .map(storeApp)
    .sort(byName);
  if (sub === "all") return [...list, ...store].sort(order);
  const ids = new Set(entries.map(appidOf));
  return [...list.filter((a) => ids.has(a.appid)), ...store];
}

/** Ein einzelner Store: Dort stehen die eingerichteten Spiele vorn. */
const isStore = (sub: Sub) => sub === "epic" || sub === "gog" || sub === "amazon";
const isFront = (a: App) => !!a.own?.front;
const isPlayed = (a: App) => !!a.rt_last_time_played;
const isSetUp = (a: App) => !a.store;
const isNoRom = (a: App) => !a.own;
const isNoRomOrPlayed = (a: App) => isNoRom(a) || isPlayed(a);
/** Was in dieser Ansicht vor dem Alphabet steht, passend zu appsFor. */
export function frontFor(view: ViewId, sort: Sort, sub: Sub): ((a: App) => boolean) | undefined {
  if (view === "pc" && isStore(sub)) return isSetUp;
  if (view === "films" || view === "tv" || view === "radio" || view === "media") return sort === "recent" ? isFront : undefined;
  if (view === "start" && sub === "favorites") return sort === "recent" ? isNoRomOrPlayed : isNoRom;
  return sort === "recent" ? isPlayed : undefined;
}

/** In der Reihenfolge, in der sie oben stehen. */
const LAUNCHERS = [
  ["laufzeit", LAUFZEIT],
  ["esde", ESDE],
  ["youtube", YOUTUBE],
  ["netflix", NETFLIX],
  ["prime", PRIME],
] as const;
export type Launcher = (typeof LAUNCHERS)[number][0];

/** Programme statt Spiele: A öffnet sie sofort. */
export const isLauncher = (a: App) => !!a.own?.direct || (isShortcut(a) && LAUNCHERS.some(([, name]) => name.test(a.display_name)));

/** Laufzeit, ES-DE und die Streaming-Seiten: Programme, die nicht zwischen den Spielen stehen, sondern oben neben den Reitern. */
export function launchers(): { app: App; kind: Launcher }[] {
  const apps = collection("type-games").filter(isLauncher);
  return LAUNCHERS.flatMap(([kind, name]) => apps.filter((a) => name.test(a.display_name)).map((app) => ({ app, kind })));
}

const historyOf = () => (Router.WindowStore?.GamepadUIMainWindowInstance as any)?.m_history;
/** So lange nach dem Start könnte Steam die Seite des Eintrags noch öffnen. */
const OPENS_MS = 5000;

/**
 * Steam öffnet beim Start erst die Seite des Spiels, dann das Ladebild. Man sähe sie kurz aufblitzen und stünde nach dem
 * Spiel dort statt da, wo man gestartet hat. Darum fällt dieser eine Schritt weg.
 */
function stayHere(appid: number): () => void {
  const history = historyOf();
  if (!history) return () => undefined;
  const push = history.push;
  const restore = () => {
    window.clearTimeout(timer);
    if (history.push === once) history.push = push;
  };
  const once = (to: any, ...rest: unknown[]) => {
    if ((to?.pathname ?? to) !== `/library/app/${appid}`) return push.call(history, to, ...rest);
    restore();
  };
  const timer = window.setTimeout(restore, OPENS_MS);
  history.push = once;
  return restore;
}

/** Spiel, bei dem Steam eine Antwort braucht: Seine Seite öffnet sich gleich mit Steams eigenem Inhalt. */
export const asking: { appid?: number } = {};
const ANSWER_MS = 60_000;
/** Hat Steam beim Start eine Rückfrage oder einen Fehler, führt der Weg doch auf die Seite des Spiels. */
function answerFor(a: App, letGo: () => void) {
  const path = `/library/app/${a.appid}`;
  // Dort kümmert sich die Seite selbst darum.
  if (historyOf()?.location?.pathname === path) return;
  const done = () => {
    window.clearTimeout(timer);
    stop();
  };
  const stop = onLaunch(a, {
    start: () => undefined,
    end: () => done(),
    ask: () => {
      done();
      letGo();
      asking.appid = a.appid;
      Navigation.Navigate(path);
    },
  });
  const timer = window.setTimeout(done, ANSWER_MS);
}

/**
 * Falls Steam doch einmal die Seite des Eintrags obenauf legt: Danach soll man dort stehen, wo man gestartet hat:
 * nach Laufzeit, ES-DE oder einer Streaming-Seite auf der Startseite, nach Filmen, Sendern und Konsolenspielen auf deren Seite.
 */
export function watchLaunchers(): () => void {
  const sub = SteamClient.GameSessions.RegisterForAppLifetimeNotifications((n: { unAppID: number; bRunning: boolean }) => {
    const own = getApp(n.unAppID)?.display_name === ROM_LAUNCHER;
    if (n.bRunning || !(own || launchers().some((l) => l.app.appid === n.unAppID))) return;
    window.setTimeout(() => {
      const path = historyOf()?.location?.pathname;
      if (path !== `/library/app/${n.unAppID}`) return;
      if (own) Navigation.NavigateBack();
      else Navigation.Navigate("/library/home");
    }, 500);
  });
  return () => sub?.unregister?.();
}

export function badge(a: App): string | undefined {
  if (a.own) return a.own.badge;
  if (a.store) return SOURCE_NAMES[a.store.source];
  return undefined;
}

/** Beschriftung für A und den großen Knopf. */
export function actionLabel(a: App): string {
  if (a.own) return a.own.action;
  if (isRunning(a)) return "Fortsetzen";
  if (isLauncher(a)) return "Öffnen";
  return isPlayable(a) ? "Spielen" : "Installieren";
}

function custom(fn: string, a: App): string[] {
  if (a.store) return [];
  try {
    const urls = appStore[fn]?.(a);
    return Array.isArray(urls) ? urls : typeof urls === "string" && urls ? [urls] : [];
  } catch {
    return [];
  }
}
const asset = (a: App, file: string) => (isShortcut(a) || a.store ? [] : [`/assets/${a.appid}/${file}`, `${CDN}/${a.appid}/${file}`]);

export const coverUrls = (a: App): string[] => a.own?.covers ?? [...(a.store?.cover ? [a.store.cover] : []), ...custom("GetCustomVerticalCapsuleURLs", a), ...custom("GetCachedVerticalCapsuleURL", a), ...asset(a, "library_600x900.jpg")];
/** Schlagworte im Shop, nach denen sich die Schrift auf dem Rücken richtet; die genauen zuerst. */
const TAG_GENRES: [number, string][] = [
  [1667, "Horror"],
  [3942, "Science Fiction"],
  [1684, "Fantasy"],
  [5716, "Mystery"],
  [1719, "Komödie"],
  [3987, "Historie"],
  [21, "Abenteuer"],
];

/** Die Hülle im Regal; ohne sie gibt es diese Ansicht nicht. */
export const isShelved = (a: App) => (a.own ? !!a.own.shelf : !isLauncher(a));
export function shelfOf(a: App): Shelved | undefined {
  if (a.own) return a.own.shelf?.();
  const released = a.rt_original_release_date || a.rt_steam_release_date;
  const tags = [...(a.store_tag ?? [])];
  const covers = coverUrls(a);
  // Steam selbst hält nur kleine Cover bereit; ein selbst gewähltes geht vor.
  const chosen = custom("GetCustomVerticalCapsuleURLs", a);
  const entry = a.store ?? (isShortcut(a) ? entryOf(a.appid) : undefined);
  const print = entry ? printOf(entry.key) : !isShortcut(a) && !(released && a.review_percentage_with_bombs) ? printOfSteam(a.appid, a.display_name) : undefined;
  const percent = a.review_percentage_with_bombs || print?.rating;
  return {
    case: gameCase(a.display_name, entry?.source ?? (isShortcut(a) ? "local" : "steam")),
    large: chosen.length ? covers : [...asset(a, "library_600x900_2x.jpg").slice(-1), ...covers],
    year: released ? String(new Date(released * 1000).getFullYear()) : print?.year,
    rating: percent ? String(percent) : undefined,
    genre: TAG_GENRES.find(([id]) => tags.includes(id))?.[1],
  };
}
export const heroUrls = (a: App): string[] => a.own?.heroes ?? [...custom("GetCustomHeroImageURLs", a), ...asset(a, "library_hero.jpg")];
export const logoUrls = (a: App): string[] => a.own?.logos ?? [...custom("GetCustomLogoImageURLs", a), ...asset(a, "logo.png")];

export function isRunning(a: App): boolean {
  try {
    return Router.MainRunningAppID === a.appid;
  } catch {
    return false;
  }
}

export const openDetails = (a: App) => (a.own ? a.own.open() : a.store ? openStoreGame(a.store) : Navigation.Navigate(`/library/app/${a.appid}`));

export const getApp = (appid: number): App | undefined => {
  try {
    return appStore.GetAppOverviewByAppID(appid) ?? undefined;
  } catch {
    return undefined;
  }
};

/** Was wir zuletzt gestartet haben, fürs Ladebild. */
export const launched: { app?: App } = {};
/** Startet, setzt fort oder installiert, je nachdem was gerade geht. */
export function play(a: App) {
  if (a.own) return a.own.play();
  if (a.store) return openStoreGame(a.store);
  try {
    if (!isPlayable(a)) SteamClient.Installs.OpenInstallWizard([a.appid]);
    else {
      const letGo = stayHere(a.appid);
      if (a.display_name !== ROM_LAUNCHER && !isLauncher(a)) answerFor(a, letGo);
      launched.app = a;
      SteamClient.Apps.RunGame(a.gameid ?? String(a.appid), "", -1, LAUNCH_FROM_LIBRARY);
    }
  } catch (e) {
    console.error("[heimspiel] Start fehlgeschlagen", e);
  }
}

/** Ladefortschritt in Prozent, solange ein Spiel noch nicht installiert ist. */
export function progress(a: App): number | undefined {
  const pct = a.per_client_data?.find((c) => String(c.clientid) === LOCAL_CLIENT)?.status_percentage ?? 0;
  return !isPlayable(a) && pct > 0 && pct < 100 ? Math.round(pct) : undefined;
}

export function isFavorite(a: App): boolean {
  if (a.own) return !!a.own.favorite;
  try {
    return !!collectionStore.BIsFavorite(a.appid);
  } catch {
    return false;
  }
}
export function toggleFavorite(a: App) {
  collectionStore.SetAppsAsFavorite([a.appid], !isFavorite(a));
}

/** Verfolgt den Start eines Spiels. `ask`: Steam braucht eine Antwort oder meldet einen Fehler. */
export function onLaunch(a: App, on: { start: () => void; end: () => void; ask: () => void }): () => void {
  const subs: any[] = [];
  const id = a.gameid ?? String(a.appid);
  const ours = (app: unknown, name: string) => name === "LaunchApp" && [id, String(a.appid)].includes(String(app));
  let action = -1;
  let question: number | undefined;
  const clear = () => window.clearTimeout(question);
  const add = (event: string, cb: (...x: any[]) => void) => {
    try {
      subs.push(SteamClient.Apps[event](cb));
    } catch (e) {
      console.error("[heimspiel]", event, e);
    }
  };
  add("RegisterForGameActionStart", (n, app, name) => {
    if (!ours(app, name)) return;
    action = n;
    on.start();
  });
  add("RegisterForGameActionTaskChange", (n) => n === action && clear());
  // Vieles beantwortet Steam sofort selbst. Erst wenn es stehen bleibt, ist der Mensch gefragt.
  add("RegisterForGameActionUserRequest", (n) => {
    if (n !== action) return;
    clear();
    question = window.setTimeout(on.ask, 1500);
  });
  add("RegisterForGameActionShowError", (n) => n === action && on.ask());
  add("RegisterForGameActionEnd", (n) => {
    if (n !== action) return;
    clear();
    on.end();
  });
  return () => {
    clear();
    subs.forEach((s) => s?.unregister?.());
  };
}

export const playtime = (min: number) => (min >= 60 ? `${Math.round(min / 60)} Std.` : `${min} Min.`);

/** „heute“, „vor 3 Tagen“, „März 2026“. */
export function ago(last: number): string {
  const midnight = new Date().setHours(0, 0, 0, 0) / 1000;
  const days = last >= midnight ? 0 : Math.ceil((midnight - last) / 86400);
  return days === 0 ? "heute" : days === 1 ? "gestern" : days < 30 ? `vor ${days} Tagen` : new Date(last * 1000).toLocaleDateString("de-DE", { month: "long", year: "numeric" });
}
export const lastPlayed = (last: number) => (last ? `Zuletzt gespielt: ${ago(last)}` : "Noch nicht gespielt");

export function statusText(a: App): string {
  if (a.own) return a.own.status;
  if (a.store) return `${SOURCE_NAMES[a.store.source]}  ·  Nicht installiert`;
  const parts = [lastPlayed(a.rt_last_time_played ?? 0)];
  if (a.minutes_playtime_forever) parts.push(playtime(a.minutes_playtime_forever));
  if (!isPlayable(a)) parts.push("Nicht installiert");
  return parts.join("  ·  ");
}

/** Gruppen zum Springen: was vorn steht, danach die Anfangsbuchstaben. */
export const FRONT = "★";
export const letterOf = (name: string) => {
  const c = name.trim().normalize("NFD")[0]?.toUpperCase() ?? "#";
  return /[A-Z]/.test(c) ? c : "#";
};
