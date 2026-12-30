// Live-TV aus öffentlichen IPTV-Listen. Gespielt wird mit mpv (py/sender.py), inklusive Zappen per Controller.
import { callable } from "@decky/api";
import { Navigation } from "@decky/ui";
import { useEffect, useState } from "react";

import type { Info } from "./info";
import { type Own, pseudo } from "./konsolen";
import { type Job, isJobRunning, startJob, started } from "./start";
import type { App, Sort } from "./steam";

declare const SteamClient: any;

export interface Programme {
  start: number;
  stop: number;
  title: string;
  desc?: string;
}

export interface Channel {
  id: string;
  name: string;
  logo: string | null;
  group: string;
  pack: string;
  badge: string;
  color: string;
  radio: boolean;
  favorite: boolean;
  favOrder?: number | null;
  last: number;
  now?: Programme;
  next?: Programme;
}

export interface ChannelDetails {
  id: string;
  name: string;
  logo: string | null;
  group: string;
  pack: string;
  badge: string;
  color: string;
  radio: boolean;
  favorite: boolean;
  favOrder?: number | null;
  favTotal?: number;
  now: Programme | null;
  schedule: Programme[];
}

export interface TvGuideRow {
  id: string;
  num: number;
  name: string;
  logo: string | null;
  color: string;
  badge: string;
  now: Programme | null;
  next: Programme | null;
  prime: Programme | null;
}

export interface TvGuide {
  scope: string;
  primeAt: number;
  rows: TvGuideRow[];
}

export interface TvPack {
  id: string;
  label: string;
  badge?: string;
}

export interface TvConfig {
  packs: string[];
  customUrl: string;
  customEpg: string;
  available: TvPack[];
}

export type TvSub = "all" | "favorites" | "mediathek" | "streaming" | "dach" | "pluto" | "samsung" | "plex" | "music" | "news" | "radio" | "custom";

const api = {
  channels: callable<[cached: boolean, force?: boolean], { result?: { set: boolean; channels: Channel[]; packs: TvPack[]; error?: string }; error?: string }>("tv_channels"),
  details: callable<[id: string], { result?: ChannelDetails; error?: string }>("tv_channel"),
  favorite: callable<[id: string, on: boolean], { result?: string[]; error?: string }>("tv_favorite"),
  moveFavorite: callable<[id: string, delta: number], { result?: string[]; error?: string }>("tv_move_favorite"),
  guide: callable<[], { result?: TvGuide; error?: string }>("tv_guide"),
  launch: callable<[id: string, queue?: string[]], Job>("tv_launch"),
  setup: callable<[packs: string[] | null, customUrl: string | null, customEpg: string | null], { result?: TvConfig; error?: string }>("tv_setup"),
};

export const TV_ROUTE = "/heimspiel/tv";
export const TV_GUIDE_ROUTE = "/heimspiel/tv-guide";

let channels: Channel[] = [];
let packs: TvPack[] = [];
let error: string | undefined;
let set = true;
let waiting = true;
let loading = false;
let version = 0;
export const tvPlace: { id?: string; queue?: string[] } = {};
const listeners = new Set<() => void>();
const changed = () => {
  version += 1;
  listeners.forEach((l) => l());
};

export function useTv() {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return { set, version, count: channels.length, error, waiting: waiting && !channels.length };
}

export const channelOf = (id: string) => channels.find((c) => c.id === id);

export function tvSubs(): { id: TvSub; label: string }[] {
  const hasFav = channels.some((c) => c.favorite);
  return [
    { id: "all", label: "Alles" },
    ...(hasFav ? [{ id: "favorites" as TvSub, label: "Favoriten" }] : []),
    { id: "mediathek", label: "Mediatheken" },
    { id: "streaming", label: "Streaming" },
    ...packs.map((p) => ({ id: p.id as TvSub, label: p.label })),
  ];
}

export async function loadTv(fresh = true, force = false) {
  if (loading && !force) return;
  loading = true;
  try {
    const steps = force ? [false] : [...(channels.length && fresh ? [] : [true]), ...(fresh ? [false] : [])];
    for (const cached of steps) {
      const { result, error: problem } = await api.channels(cached, force && !cached);
      error = result?.error ?? problem;
      if (result) {
        set = result.set;
        packs = result.packs;
        if (JSON.stringify(result.channels) !== JSON.stringify(channels)) channels = result.channels;
      }
      if (!cached || !set) waiting = false;
      changed();
    }
  } catch (e) {
    console.error("[heimspiel] Live-TV", e);
    waiting = false;
    changed();
  } finally {
    loading = false;
  }
}

export async function channelDetails(id: string): Promise<ChannelDetails> {
  const { result, error: problem } = await api.details(id);
  if (!result) throw new Error(problem);
  return result;
}

export async function loadTvGuide(): Promise<TvGuide> {
  const { result, error: problem } = await api.guide();
  if (!result) throw new Error(problem);
  return result;
}

function applyFavorites(ordered: string[]) {
  const pos = new Map(ordered.map((cid, i) => [cid, i + 1]));
  channels = channels.map((c) => {
    const order = pos.get(c.id) ?? null;
    return c.favorite === (order !== null) && c.favOrder === order ? c : { ...c, favorite: order !== null, favOrder: order };
  });
  changed();
}

export async function toggleChannelFavorite(id: string, on: boolean) {
  const { result } = await api.favorite(id, on);
  if (result) applyFavorites(result);
}

export async function moveChannelFavorite(id: string, delta: number) {
  const { result } = await api.moveFavorite(id, delta);
  if (result) applyFavorites(result);
}

export async function setupTv(packsList: string[] | null, customUrl: string | null, customEpg: string | null): Promise<TvConfig> {
  const { result, error: problem } = await api.setup(packsList, customUrl, customEpg);
  if (!result) throw new Error(problem);
  if (packsList !== null || customUrl !== null || customEpg !== null) {
    channels = [];
    waiting = true;
    void loadTv(true, true);
  }
  return result;
}

export const hhmm = (ts: number) => new Date(ts * 1000).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });

export function liveNow(p?: Programme | null): Programme | undefined {
  if (!p) return undefined;
  const now = Date.now() / 1000;
  return p.start <= now && now < p.stop ? p : undefined;
}

export function liveProgress(p?: Programme | null): number | undefined {
  const cur = liveNow(p);
  if (!cur) return undefined;
  return Math.max(0, Math.min(1, (Date.now() / 1000 - cur.start) / Math.max(1, cur.stop - cur.start)));
}

const EMPTY: Info = { text: "", about: [], tags: [], developer: "", publisher: "", release: "", languages: "", shots: [], trailers: [], features: [], notes: [], devices: [], minimum: [], recommended: [] };

function channelApp(ch: Channel, front: boolean, queue: string[], mixed = false): App {
  const cur = liveNow(ch.now);
  const status = cur ? `${cur.title}  ·  ${hhmm(cur.start)} – ${hhmm(cur.stop)}` : [ch.group, ch.badge].filter(Boolean).join("  ·  ");
  const open = () => {
    tvPlace.id = ch.id;
    tvPlace.queue = queue;
    Navigation.Navigate(TV_ROUTE);
  };
  const play = () => void playChannel(ch, queue);
  const badge = mixed ? "Live-TV" : ch.favOrder ? `#${ch.favOrder}  ${ch.badge}` : ch.badge;
  const own: Own = {
    covers: ch.logo ? [ch.logo] : [],
    heroes: ch.logo ? [ch.logo] : [],
    logos: [],
    status,
    action: "Einschalten",
    badge,
    tile: ch.color,
    direct: false,
    favorite: ch.favorite,
    front,
    note: cur?.title,
    progress: liveProgress(cur),
    info: async () => {
      const d = await channelDetails(ch.id);
      const active = liveNow(d.now);
      const nextLine = d.schedule[0] ? `\nDanach (${hhmm(d.schedule[0].start)}): ${d.schedule[0].title}` : "";
      const text = active ? `${active.title} (${hhmm(active.start)} – ${hhmm(active.stop)})${active.desc ? `\n\n${active.desc}` : ""}${nextLine}` : `${d.group}  ·  ${d.badge}`;
      return { ...EMPTY, text, tags: [d.group, d.badge].filter(Boolean) };
    },
    open,
    play,
  };
  const app = pseudo(`tv:${ch.id}`, ch.name, own);
  app.rt_last_time_played = ch.last;
  return app;
}

const byName = (a: Channel, b: Channel) => a.name.localeCompare(b.name, "de", { sensitivity: "base", numeric: true });
const byFavOrder = (a: Channel, b: Channel) => (a.favOrder ?? 9999) - (b.favOrder ?? 9999) || byName(a, b);

export function tvApps(sub: TvSub, sort: Sort): App[] {
  const filtered = channels.filter((c) => (sub === "all" ? true : sub === "favorites" ? c.favorite : c.pack === sub));
  let ordered: Channel[];
  let frontSet = new Set<string>();
  if (sort === "name") {
    ordered = [...filtered].sort(byName);
  } else {
    const favs = filtered.filter((c) => c.favorite).sort(byFavOrder);
    const recent = filtered.filter((c) => !c.favorite && c.last > 0).sort((a, b) => b.last - a.last);
    const rest = filtered.filter((c) => !c.favorite && !c.last);
    frontSet = new Set([...favs, ...recent].map((c) => c.id));
    ordered = [...favs, ...recent, ...rest];
  }
  const queue = ordered.map((c) => c.id);
  return ordered.map((c) => channelApp(c, frontSet.has(c.id), queue));
}

export const searchableChannels = (): App[] => {
  const queue = channels.map((c) => c.id);
  return channels.map((c) => channelApp(c, false, queue, true));
};

export const isChannelRunning = (id: string) => isJobRunning(`tv:${id}`);

export async function playChannel(ch: { id: string; name: string }, queue?: string[]) {
  tvPlace.id = ch.id;
  if (queue) tvPlace.queue = queue;
  await startJob("tv", `tv:${ch.id}`, ch.name, () => api.launch(ch.id, queue ?? tvPlace.queue));
}

const START_DELAY_MS = 7000;
const SAVED_MS = 1000;
let timer = 0;
let watch: { unregister?: () => void } | undefined;

export function startTv() {
  timer = window.setTimeout(() => void loadTv(), START_DELAY_MS);
  watch = SteamClient.GameSessions.RegisterForAppLifetimeNotifications((n: { bRunning: boolean }) => {
    if (!n.bRunning && started.page === "tv") window.setTimeout(() => void loadTv(false), SAVED_MS);
  });
}

export function stopTv() {
  window.clearTimeout(timer);
  watch?.unregister?.();
}
