// Zugriff auf Steams interne Objekte. Vorgehen angelehnt an decky-ps5-dashboard (MIT, kromossomo).
import { Navigation, Router } from "@decky/ui";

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
}

declare const collectionStore: any;
declare const appStore: any;
declare const SteamClient: any;

const SHORTCUT = 1073741824;
const LOCAL_CLIENT = "0";
const LAUNCH_FROM_LIBRARY = 100;
const CDN = "https://shared.steamstatic.com/store_item_assets/steam/apps";

const LAUFZEIT = /^laufzeit$/i;
const ESDE = /^(es-de|emulationstation)/i;

export type ViewId = "all" | "installed" | "laufzeit" | "consoles" | "favorites";
export type Sort = "recent" | "name";

export const VIEWS: { id: ViewId; label: string }[] = [
  { id: "all", label: "Alle Spiele" },
  { id: "installed", label: "Installiert" },
  { id: "laufzeit", label: "Laufzeit" },
  { id: "consoles", label: "Konsolen" },
  { id: "favorites", label: "Favoriten" },
];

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
    return [...(collectionStore.GetCollection(id)?.visibleApps ?? [])].filter((a: App) => !isForeign(a));
  } catch {
    return [];
  }
}

export function appsFor(view: ViewId, sort: Sort): App[] {
  let list = collection(view === "favorites" ? "favorite" : "type-games");
  if (view === "installed") list = list.filter(isPlayable);
  if (view === "laufzeit") list = list.filter((a) => isShortcut(a) && LAUFZEIT.test(a.display_name));
  if (view === "consoles") list = list.filter((a) => isShortcut(a) && ESDE.test(a.display_name));
  const byName = (a: App, b: App) => a.display_name.localeCompare(b.display_name, "de", { sensitivity: "base" });
  return list.sort((a, b) =>
    sort === "name" ? byName(a, b) : (b.rt_last_time_played ?? 0) - (a.rt_last_time_played ?? 0) || byName(a, b),
  );
}

export function badge(a: App): string | undefined {
  if (!isShortcut(a)) return undefined;
  if (LAUFZEIT.test(a.display_name)) return "Laufzeit";
  if (ESDE.test(a.display_name)) return "Konsolen";
  return undefined;
}

/** Beschriftung für A und den großen Knopf. */
export function actionLabel(a: App): string {
  if (isRunning(a)) return "Fortsetzen";
  if (badge(a)) return "Öffnen";
  return isPlayable(a) ? "Spielen" : "Installieren";
}

function custom(fn: string, a: App): string[] {
  try {
    const urls = appStore[fn]?.(a);
    return Array.isArray(urls) ? urls : typeof urls === "string" && urls ? [urls] : [];
  } catch {
    return [];
  }
}
const asset = (a: App, file: string) =>
  isShortcut(a) ? [] : [`/assets/${a.appid}/${file}`, `${CDN}/${a.appid}/${file}`];

export const coverUrls = (a: App) => [
  ...custom("GetCustomVerticalCapsuleURLs", a),
  ...custom("GetCachedVerticalCapsuleURL", a),
  ...asset(a, "library_600x900.jpg"),
];
export const heroUrls = (a: App) => [...custom("GetCustomHeroImageURLs", a), ...asset(a, "library_hero.jpg")];
export const logoUrls = (a: App) => [...custom("GetCustomLogoImageURLs", a), ...asset(a, "logo.png")];

export function isRunning(a: App): boolean {
  try {
    return Router.MainRunningAppID === a.appid;
  } catch {
    return false;
  }
}

export const openDetails = (a: App) => Navigation.Navigate(`/library/app/${a.appid}`);

export const getApp = (appid: number): App | undefined => {
  try {
    return appStore.GetAppOverviewByAppID(appid) ?? undefined;
  } catch {
    return undefined;
  }
};

/** Startet, setzt fort oder installiert, je nachdem was gerade geht. */
export function play(a: App) {
  try {
    if (!isPlayable(a)) SteamClient.Installs.OpenInstallWizard([a.appid]);
    else SteamClient.Apps.RunGame(a.gameid ?? String(a.appid), "", -1, LAUNCH_FROM_LIBRARY);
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

export function statusText(a: App): string {
  const parts: string[] = [];
  const last = a.rt_last_time_played ?? 0;
  if (last) {
    const midnight = new Date().setHours(0, 0, 0, 0) / 1000;
    const days = last >= midnight ? 0 : Math.ceil((midnight - last) / 86400);
    parts.push(
      "Zuletzt gespielt: " +
        (days === 0
          ? "heute"
          : days === 1
            ? "gestern"
            : days < 30
              ? `vor ${days} Tagen`
              : new Date(last * 1000).toLocaleDateString("de-DE", { month: "long", year: "numeric" })),
    );
  } else parts.push("Noch nicht gespielt");
  if (a.minutes_playtime_forever) parts.push(playtime(a.minutes_playtime_forever));
  if (!isPlayable(a)) parts.push("Nicht installiert");
  return parts.join("  ·  ");
}
