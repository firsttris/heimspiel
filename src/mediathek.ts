// Mediatheken (ARD, ZDF, ARTE, 3sat, ORF, SRF …) über MediathekViewWeb; gespielt wird mit film.py.
import { callable, toaster } from "@decky/api";
import { Navigation } from "@decky/ui";
import { useEffect, useState } from "react";

import { clock, minutes } from "./filme";
import type { Info } from "./info";
import { type Own, pseudo } from "./konsolen";
import { type Job, isJobRunning, startJob, started } from "./start";
import type { App, Sort } from "./steam";

declare const SteamClient: any;

export interface MediathekItem {
  id: string;
  channel: string;
  sender: string;
  color: string;
  topic: string;
  title: string;
  description: string;
  timestamp: number;
  duration: number;
  url: string;
  hd: boolean;
  subtitle: string | null;
}

export interface MediathekStand {
  id: string;
  last: number;
  position: number;
  duration: number;
  seen: boolean;
}

/** Eine Reihe, etwa „Terra X“, mit ihrer neuesten Folge; `single`, wenn es nur diese gibt. */
interface Show {
  item: MediathekItem;
  single: boolean;
  favorite: boolean;
}

export interface MediathekDetails {
  item: MediathekItem;
  related: MediathekItem[];
  stand: MediathekStand | null;
}

const api = {
  list: callable<[cached: boolean, channel?: string], { result?: { shows: Show[]; watching: MediathekItem[]; stands: MediathekStand[]; error?: string }; error?: string }>("mediathek_list"),
  show: callable<[channel: string, topic: string], { result?: { items: MediathekItem[]; stands: MediathekStand[] }; error?: string }>("mediathek_show"),
  favorite: callable<[id: string, on: boolean], { error?: string }>("mediathek_favorite"),
  search: callable<[text: string], { result?: { items: MediathekItem[] }; error?: string }>("mediathek_search"),
  details: callable<[id: string], { result?: MediathekDetails; error?: string }>("mediathek_details"),
  mark: callable<[id: string, seen: boolean], { result?: MediathekStand[]; error?: string }>("mediathek_mark"),
  base: callable<[], string>("media_url"),
  launch: callable<[id: string, again?: boolean], Job>("mediathek_launch"),
};

export const MEDIATHEK_ROUTE = "/heimspiel/mediathek";
export const REIHE_ROUTE = "/heimspiel/reihe";
export const MEDIATHEK_CHANNELS = [
  { id: "", label: "Alle" },
  { id: "ARD", label: "ARD" },
  { id: "ZDF", label: "ZDF" },
  { id: "ARTE.DE", label: "ARTE" },
  { id: "3Sat", label: "3sat" },
  { id: "PHOENIX", label: "Phoenix" },
  { id: "KiKA", label: "KiKA" },
  { id: "BR", label: "BR" },
  { id: "NDR", label: "NDR" },
  { id: "WDR", label: "WDR" },
  { id: "SWR", label: "SWR" },
  { id: "ORF", label: "ORF" },
  { id: "SRF", label: "SRF" },
] as const;

let shows: Show[] = [];
let watching: MediathekItem[] = [];
/** Die Folgen der Reihen, die schon offen waren. */
const episodes = new Map<string, MediathekItem[]>();
let stands: MediathekStand[] = [];
let channel = "";
/** Unser eigener Bilderdienst; er sucht das Vorschaubild auf der Seite des Senders. */
let base = "";
export const mediathekBase = async () => (base ||= await api.base());
/** Was von MediathekViewWeb kommt, hat nur einen Pfad zu unserem Bilderdienst. */
export const picture = (url: string) => (url.startsWith("/") ? (base ? base + url : "") : url);
let error: string | undefined;
let waiting = true;
let reqSeq = 0;
let version = 0;
export const mediathekPlace: { id?: string; show?: MediathekItem } = {};
const listeners = new Set<() => void>();
const changed = () => {
  version += 1;
  listeners.forEach((l) => l());
};

export function useMediathek() {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return { version, channel, error, waiting: waiting && !shows.length };
}

export const mediathekItemOf = (id: string) => [...watching, ...shows.map((s) => s.item), ...[...episodes.values()].flat()].find((x) => x.id === id);
export const mediathekStandOf = (id: string) => stands.find((s) => s.id === id);

export async function loadMediathek(fresh = true, target = channel) {
  const seq = ++reqSeq;
  const switched = target !== channel;
  if (switched) {
    channel = target;
    shows = [];
    watching = [];
    waiting = true;
    changed();
  }
  try {
    base ||= await api.base();
    const steps = [...(shows.length && fresh && !switched ? [] : [true]), ...(fresh ? [false] : [])];
    for (const cached of steps) {
      const { result, error: problem } = await api.list(cached, target);
      if (seq !== reqSeq) return;
      error = result?.error ?? problem;
      if (result) {
        stands = result.stands;
        watching = result.watching;
        if (JSON.stringify(result.shows) !== JSON.stringify(shows)) shows = result.shows;
      }
      if (!cached) waiting = false;
      changed();
    }
  } catch (e) {
    if (seq !== reqSeq) return;
    console.error("[heimspiel] Mediathek", e);
    waiting = false;
    changed();
  }
}

export const showKey = (x: MediathekItem) => `${x.channel}/${x.topic}`;
export const isFavoriteShow = (x: MediathekItem) => shows.some((s) => s.favorite && showKey(s.item) === showKey(x));

export async function loadShow(x: MediathekItem) {
  const { result, error: problem } = await api.show(x.channel, x.topic);
  if (!result) throw new Error(problem);
  episodes.set(showKey(x), result.items);
  stands = result.stands;
  changed();
}

export async function favoriteShow(x: MediathekItem, on: boolean) {
  const { error: problem } = await api.favorite(x.id, on);
  if (problem) return void toaster.toast({ title: "Nicht gemerkt", body: problem });
  await loadMediathek(false);
}

export const pictureOf = (item: MediathekItem) => (base ? [`${base}/bild/${item.id}`] : []);
export async function markMediathek(id: string, seen: boolean) {
  const { result, error: problem } = await api.mark(id, seen);
  if (!result) return void toaster.toast({ title: "Nicht gemerkt", body: problem });
  stands = result;
  changed();
}

export async function mediathekDetails(id: string): Promise<MediathekDetails> {
  const { result, error: problem } = await api.details(id);
  if (!result) throw new Error(problem);
  return result;
}

export const dateText = (ts: number) =>
  ts ? new Date(ts * 1000).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" }) : "";

export const mediathekMeta = (item: MediathekItem, stand?: MediathekStand | null) =>
  [
    item.sender,
    item.duration ? minutes(Math.max(1, Math.round(item.duration / 60))) : "",
    dateText(item.timestamp),
    item.hd ? "HD" : "",
    stand?.seen ? "Gesehen" : stand ? `bei ${clock(stand.position)}` : "",
  ].filter(Boolean).join("  ·  ");

const EMPTY: Info = { text: "", about: [], tags: [], developer: "", publisher: "", release: "", languages: "", shots: [], trailers: [], features: [], notes: [], devices: [], minimum: [], recommended: [] };

/** Die Kachel einer Reihe; sie öffnet ihre Folgen. */
function showApp({ item, favorite }: Show): App {
  const open = () => {
    mediathekPlace.show = item;
    Navigation.Navigate(REIHE_ROUTE);
  };
  const app = pseudo(`reihe:${showKey(item)}`, item.topic, {
    covers: base ? [`${base}/kachel/${item.id}`] : [],
    heroes: pictureOf(item),
    logos: [],
    status: `${item.sender}  ·  Neu am ${dateText(item.timestamp)}: ${item.title}`,
    action: "Neueste Folge abspielen",
    badge: item.sender,
    tile: item.color,
    caption: item.topic,
    direct: false,
    favorite,
    front: favorite,
    info: async () => ({ ...EMPTY, text: item.description, tags: [item.sender] }),
    open,
    play: () => void playMediathek(item),
  });
  app.rt_last_time_played = item.timestamp;
  return app;
}

/** `inside`: in der eigenen Reihe steht deren Name schon oben. */
export function mediathekApp(item: MediathekItem, front: boolean, mixed = false, inside = false): App {
  const stand = mediathekStandOf(item.id);
  const display = !inside && item.topic && !item.title.toLowerCase().includes(item.topic.toLowerCase()) ? `${item.topic}: ${item.title}` : item.title;
  const open = () => {
    mediathekPlace.id = item.id;
    Navigation.Navigate(MEDIATHEK_ROUTE);
  };
  const play = () => void playMediathek(item);
  const own: Own = {
    covers: base ? [`${base}/kachel/${item.id}`] : [],
    heroes: pictureOf(item),
    logos: [],
    status: mediathekMeta(item, stand),
    action: "Abspielen",
    badge: mixed ? `${item.sender} · Mediathek` : inside ? undefined : item.sender,
    tile: item.color,
    caption: display,
    direct: false,
    front,
    text: inside ? item.description : undefined,
    note: item.duration ? minutes(Math.max(1, Math.round(item.duration / 60))) : undefined,
    progress: stand && !stand.seen ? stand.position / stand.duration : undefined,
    seen: stand?.seen,
    info: async () => ({
      ...EMPTY,
      text: item.description || `${item.sender}${item.topic ? `  ·  ${item.topic}` : ""}`,
      tags: [item.sender, item.topic, item.hd ? "HD" : ""].filter(Boolean),
    }),
    open,
    play,
  };
  const app = pseudo(`mediathek:${item.id}`, display, own);
  app.rt_last_time_played = stand?.last ?? item.timestamp;
  return app;
}

const byTitle = (a: App, b: App) => a.display_name.localeCompare(b.display_name, "de", { sensitivity: "base", numeric: true });

/** Angefangenes, dann Lieblingsreihen, dann alle Reihen: von A bis Z oder die mit der neuesten Folge zuerst. */
export function mediathekApps(sort: Sort): App[] {
  const begun = new Set(watching.map((x) => x.id));
  const all = shows.filter((s) => !s.single || !begun.has(s.item.id)).map((s) => (s.single || !s.item.topic ? mediathekApp(s.item, false) : showApp(s)));
  if (sort === "name") all.sort(byTitle);
  return [...watching.map((x) => mediathekApp(x, true)), ...all.filter((a) => a.own!.front), ...all.filter((a) => !a.own!.front)];
}

/** Die vorige oder nächste Reihe, in der Reihenfolge der Kacheln. */
export function neighbour(x: MediathekItem, dir: number): MediathekItem | undefined {
  const all = shows.filter((s) => !s.single && s.item.topic).sort((a, b) => Number(b.favorite) - Number(a.favorite));
  const at = all.findIndex((s) => showKey(s.item) === showKey(x));
  return at < 0 ? undefined : all[(at + dir + all.length) % all.length]?.item;
}

export function showApps(x: MediathekItem, sort: Sort): App[] | undefined {
  const all = episodes.get(showKey(x))?.map((e) => mediathekApp(e, false, false, true));
  return sort === "name" ? all?.sort(byTitle) : all;
}

export async function searchMediathek(text: string): Promise<App[]> {
  if (text.trim().length < 2) return [];
  base ||= await api.base();
  const { result } = await api.search(text);
  return (result?.items ?? []).map((x) => mediathekApp(x, false, true));
}

export const isMediathekRunning = (id: string) => isJobRunning(`mediathek:${id}`);

export async function playMediathek(item: { id: string; title: string }, again = false) {
  mediathekPlace.id = item.id;
  await startJob("mediathek", `mediathek:${item.id}`, item.title, () => api.launch(item.id, again));
}

const SAVED_MS = 1000;
let watch: { unregister?: () => void } | undefined;

export function startMediathek() {
  watch = SteamClient.GameSessions.RegisterForAppLifetimeNotifications((n: { bRunning: boolean }) => {
    if (!n.bRunning && started.page === "mediathek") window.setTimeout(() => void loadMediathek(false), SAVED_MS);
  });
}

export function stopMediathek() {
  watch?.unregister?.();
}
