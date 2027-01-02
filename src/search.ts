// Suche über alles: Steam, Stores und Konsolen. Das Suchfeld selbst bleibt das von Steam.
import { Navigation, Router } from "@decky/ui";

import { ownedFilm, searchableFilms } from "./filme";
import { pseudo, searchRoms } from "./konsolen";
import { searchMediathek } from "./mediathek";
import { searchStremio } from "./stremio";
import { App, appsFor, isPlayable } from "./steam";
import { searchableChannels } from "./tv";

declare const searchstore: any;

const PAST = "heimspiel-suchen";
const PAST_MAX = 8;

/** Nur Buchstaben und Ziffern, ohne Akzente. Wie `words` in konsolen.py. */
export const words = (name: string) =>
  name
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/\p{M}|['’]/gu, "")
    .match(/[\p{L}\p{N}]+/gu)
    ?.join(" ") ?? "";

/** 0: Name beginnt so, 1: alle Wörter kommen als Wortanfang vor, 2: steht mittendrin. Wie `rank` in konsolen.py. */
export function rank(name: string, wanted: string): number | undefined {
  const [n, w] = [name.replace(/ /g, ""), wanted.replace(/ /g, "")];
  if (n.startsWith(w)) return 0;
  if (wanted.split(" ").every((x) => ` ${name}`.includes(` ${x}`))) return 1;
  return w.length > 2 && n.includes(w) ? 2 : undefined;
}

/** Aus der Mediathek heraus wird nur dort gesucht, dafür bei allen Sendern. */
export const searchPlace: { media?: boolean } = {};

export interface Hits {
  text: string;
  apps: App[];
  count: number;
  error?: string;
}

/** Alle Treffer: der beste Name zuerst, bei gleichem Rang Spielbares und zuletzt Gespieltes vorn. */
export async function search(text: string): Promise<Hits> {
  const wanted = words(text);
  if (!wanted) return { text, apps: [], count: 0 };
  const own = new Map<number, App>();
  for (const a of [...appsFor("pc", "name", "all"), ...searchableFilms(), ...searchableChannels()]) own.set(a.appid, a);
  const found = [...own.values()].filter((a) => rank(words(a.display_name), wanted) !== undefined);
  const none = (e: unknown) => ({ apps: [] as App[], error: e instanceof Error ? e.message : String(e) });
  const [roms, mediathek, stremio] = await Promise.all([searchRoms(text).catch((e) => ({ ...none(e), count: 0 })), searchMediathek(text).catch(() => [] as App[]), searchStremio(text, ownedFilm).catch(none)]);
  // Ein Titel aus Namarr steht nur einmal da, auch wenn nur Stremios Name zur Suche passt.
  const shown = new Set(found.map((a) => a.appid));
  const films = stremio.apps.filter((a) => !shown.has(a.appid) && !!shown.add(a.appid));
  const sorted = [...found, ...roms.apps, ...mediathek, ...films]
    .map((app) => ({ app, rank: rank(words(app.display_name), wanted) ?? 2, ready: isPlayable(app) ? 0 : 1, last: app.rt_last_time_played ?? 0 }))
    .sort((a, b) => a.rank - b.rank || a.ready - b.ready || b.last - a.last || a.app.display_name.localeCompare(b.app.display_name, "de", { sensitivity: "base", numeric: true }));
  return { text, apps: sorted.map((x) => x.app), count: found.length + roms.count + mediathek.length + films.length, error: ("error" in roms ? roms.error : undefined) ?? stremio.error };
}

/** Letzte Kachel: weiter im Steam-Shop. */
export function shopTile(text: string): App {
  const open = () => {
    remember(text);
    Navigation.NavigateToSteamWeb(`https://store.steampowered.com/search/?term=${encodeURIComponent(text)}`);
  };
  return pseudo("suche:shop", "Im Steam-Shop suchen", { covers: [], heroes: [], logos: [], status: `Nach „${text}“`, action: "Öffnen", color: "#2a475e", direct: true, open, play: open });
}

export const pastSearches = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(PAST) ?? "[]");
  } catch {
    return [];
  }
};
export function remember(text: string) {
  const term = text.trim();
  if (term) localStorage.setItem(PAST, JSON.stringify([term, ...pastSearches().filter((x) => x.toLowerCase() !== term.toLowerCase())].slice(0, PAST_MAX)));
}

/** Steams Suchfeld: sein Text, Änderungen daran und die Eingabetaste. */
export const field = {
  get: (): string => searchstore.GetSearchText().Value,
  set: (text: string) => searchstore.SetSearchText(text),
  /** Öffnet die Suche mit Cursor im Feld und der Bildschirmtastatur. */
  open() {
    Navigation.Navigate("/search");
    window.setTimeout(() => (Router.WindowStore?.GamepadUIMainWindowInstance as any)?.HeaderStore?.ActivateSearchBox?.(), 150);
  },
  onChange(cb: () => void): () => void {
    const sub = searchstore.GetSearchText().Subscribe(cb);
    return () => sub?.Unsubscribe?.();
  },
  onEnter(cb: () => void): () => void {
    const sub = (Router.WindowStore?.GamepadUIMainWindowInstance as any)?.HeaderStore?.m_AcceptSearchTextCallbackList?.Register(cb);
    return () => sub?.Unregister?.();
  },
};
