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

export interface MediathekDetails {
  item: MediathekItem;
  related: MediathekItem[];
  stand: MediathekStand | null;
}

const api = {
  list: callable<[cached: boolean, channel?: string], { result?: { items: MediathekItem[]; stands: MediathekStand[]; error?: string }; error?: string }>("mediathek_list"),
  search: callable<[text: string], { result?: { items: MediathekItem[] }; error?: string }>("mediathek_search"),
  details: callable<[id: string], { result?: MediathekDetails; error?: string }>("mediathek_details"),
  mark: callable<[id: string, seen: boolean], { result?: MediathekStand[]; error?: string }>("mediathek_mark"),
  base: callable<[], string>("media_url"),
  launch: callable<[id: string, again?: boolean], Job>("mediathek_launch"),
};

export const MEDIATHEK_ROUTE = "/heimspiel/mediathek";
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

let items: MediathekItem[] = [];
let stands: MediathekStand[] = [];
let channel = "";
/** Unser eigener Bilderdienst; er sucht das Vorschaubild auf der Seite des Senders. */
let base = "";
let error: string | undefined;
let waiting = true;
let reqSeq = 0;
let version = 0;
export const mediathekPlace: { id?: string } = {};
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
  return { version, channel, count: items.length, error, waiting: waiting && !items.length };
}

export const mediathekItemOf = (id: string) => items.find((x) => x.id === id);
export const mediathekStandOf = (id: string) => stands.find((s) => s.id === id);

export async function loadMediathek(fresh = true, target = channel) {
  const seq = ++reqSeq;
  const switched = target !== channel;
  if (switched) {
    channel = target;
    items = [];
    waiting = true;
    changed();
  }
  try {
    base ||= await api.base();
    const steps = [...(items.length && fresh && !switched ? [] : [true]), ...(fresh ? [false] : [])];
    for (const cached of steps) {
      const { result, error: problem } = await api.list(cached, target);
      if (seq !== reqSeq) return;
      error = result?.error ?? problem;
      if (result) {
        stands = result.stands;
        if (JSON.stringify(result.items) !== JSON.stringify(items)) items = result.items;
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

export const pictureOf = (item: MediathekItem) => (base ? [`${base}/bild/${item.id}`] : []);
export async function markMediathek(id: string, seen: boolean) {
  const { result, error: problem } = await api.mark(id, seen);
  if (!result) return void toaster.toast({ title: "Nicht gemerkt", body: problem });
  stands = result;
  changed();
}

export const selectMediathekChannel = (next: string) => void loadMediathek(true, next);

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

export function mediathekApp(item: MediathekItem, front: boolean, mixed = false): App {
  const stand = mediathekStandOf(item.id);
  const display = item.topic && !item.title.toLowerCase().includes(item.topic.toLowerCase()) ? `${item.topic}: ${item.title}` : item.title;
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
    badge: mixed ? `${item.sender} · Mediathek` : item.sender,
    tile: item.color,
    caption: display,
    direct: false,
    front,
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

const byTitle = (a: MediathekItem, b: MediathekItem) => a.title.localeCompare(b.title, "de", { sensitivity: "base", numeric: true });

export function mediathekApps(sort: Sort): App[] {
  if (sort === "name") return [...items].sort(byTitle).map((x) => mediathekApp(x, false));
  const watching = items
    .filter((x) => {
      const s = mediathekStandOf(x.id);
      return s && !s.seen;
    })
    .sort((a, b) => (mediathekStandOf(b.id)?.last ?? 0) - (mediathekStandOf(a.id)?.last ?? 0));
  const watchingSet = new Set(watching.map((x) => x.id));
  const rest = items.filter((x) => !watchingSet.has(x.id));
  return [...watching.map((x) => mediathekApp(x, true)), ...rest.map((x) => mediathekApp(x, false))];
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
