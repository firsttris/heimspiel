// Live-TV aus öffentlichen IPTV-Listen. Gespielt wird mit mpv (py/sender.py), inklusive Zappen per Controller.
import { callable } from "@decky/api";
import { Navigation } from "@decky/ui";
import { useEffect, useState } from "react";

import type { Info } from "./info";
import { type Own, pseudo } from "./konsolen";
import { type Job, isJobRunning, startJob, started } from "./start";
import { type App, FRONT, type Sort, letterOf } from "./steam";

declare const SteamClient: any;

export interface Programme {
  start: number;
  stop: number;
  title: string;
  desc?: string;
  icon?: string;
  genre?: keyof typeof GENRES;
  /** IMDb-Note, nur bei Spielfilmen, die sicher erkannt sind. */
  rating?: number;
  year?: number;
}
/** Name und Farbe je Art; dieselben wie in py/sender.py. */
export const GENRES = {
  film: ["Film", "#a98bff"],
  series: ["Serie", "#5aa2ff"],
  anime: ["Anime", "#ff5c8a"],
  doc: ["Doku", "#2fc3b4"],
  news: ["Nachrichten", "#9fb0c2"],
  kids: ["Kinder", "#ffd23e"],
  music: ["Musik", "#e96bd0"],
  sport: ["Sport", "#4fd37a"],
  show: ["Shows", "#ff9d5c"],
} as const;
export const grade = (rating: number) => rating.toLocaleString("de-DE", { minimumFractionDigits: 1 });

export interface Channel {
  id: string;
  name: string;
  logo: string | null;
  group: string;
  pack: string;
  badge: string;
  color: string;
  radio: boolean;
  /** Worunter der Sender in der Auswahl steht; leer, wenn es unklar ist. */
  kinds: TvKind[];
  /** Nur bei Radio: unter welcher Taste der Sender steht. */
  band?: Band;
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

/** Die Auswahl über den Sendern: was sie zeigen, nicht woher sie kommen. */
const KINDS = {
  tv: "TV-Sender",
  film: "Filme",
  series: "Serien",
  anime: "Anime",
  doc: "Doku",
  show: "Shows",
  kids: "Kinder",
  music: "Musik",
  sport: "Sport",
  news: "Nachrichten",
  radio: "Radio",
} as const;
type TvKind = keyof typeof KINDS;
/** Die Tasten am Radio, von links nach rechts; ihre Beschriftung steckt im Bild. */
export const BANDS = { favoriten: "Favoriten", pop: "Pop", rock: "Rock", dance: "Dance", oldies: "80er", schlager: "Schlager", klassik: "Klassik", news: "News", kinder: "Kinder", regional: "Regional" } as const;
export type Band = keyof typeof BANDS;
/** Was ein Radiosender gerade spielt. */
export interface Song { artist: string; title: string; cover?: string }
export interface OnAir { id?: string; ready?: boolean; error?: boolean; song?: Song | null }
export type TvSub = "all" | "favorites" | "custom" | TvKind;

const api = {
  channels: callable<[cached: boolean, force?: boolean], { result?: { set: boolean; channels: Channel[]; error?: string }; error?: string }>("tv_channels"),
  details: callable<[id: string], { result?: ChannelDetails; error?: string }>("tv_channel"),
  favorite: callable<[id: string, on: boolean], { result?: string[]; error?: string }>("tv_favorite"),
  moveFavorite: callable<[id: string, delta: number], { result?: string[]; error?: string }>("tv_move_favorite"),
  guide: callable<[ids: string[]], { result?: Record<string, Programme[]>; error?: string }>("tv_guide"),
  launch: callable<[id: string, queue?: string[]], Job>("tv_launch"),
  radioPlay: callable<[id: string], { result?: OnAir; error?: string }>("radio_play"),
  radioStop: callable<[], unknown>("radio_stop"),
  radioState: callable<[], { result?: OnAir; error?: string }>("radio_state"),
  radioPeek: callable<[id: string], { result?: Song | null; error?: string }>("radio_peek"),
  setup: callable<[packs: string[] | null, customUrl: string | null, customEpg: string | null], { result?: TvConfig; error?: string }>("tv_setup"),
};

export const TV_ROUTE = "/heimspiel/tv";

let channels: Channel[] = [];
let error: string | undefined;
let set = true;
let waiting = true;
let loading = false;
let version = 0;
/** `guide`: aus der Programmübersicht eingeschaltet, danach geht es dorthin zurück. */
export const tvPlace: { id?: string; queue?: string[]; guide?: boolean } = {};
/** Wo man in der Programmübersicht steht: Sender, gewählte Zeit und linker Rand. Ohne Zeit gilt jetzt. */
export const guidePlace: { id?: string; at?: number; from?: number } = {};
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
  return { set, radio: channels.some((c) => c.radio), version, count: channels.length, error, waiting: waiting && !channels.length };
}

export const channelOf = (id: string) => channels.find((c) => c.id === id);

export function tvSubs(): { id: TvSub; label: string }[] {
  const hasFav = channels.some((c) => c.favorite && !c.radio);
  return [
    { id: "all", label: "Alles" },
    ...(hasFav ? [{ id: "favorites" as TvSub, label: "Favoriten" }] : []),
    ...(Object.keys(KINDS) as TvKind[]).filter((k) => k !== "radio" && channels.some((c) => c.kinds.includes(k))).map((id) => ({ id, label: KINDS[id] })),
    ...(channels.some((c) => c.pack === "custom") ? [{ id: "custom" as TvSub, label: "Eigene Liste" }] : []),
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

const GUIDE_MAX_AGE_MS = 10 * 60 * 1000;
const guide = new Map<string, { at: number; shows: Programme[] }>();
export const programmeOf = (id?: string): Programme[] => (id && guide.get(id)?.shows) || [];
/** Holt das Programm der Sender, die noch fehlen oder veraltet sind; meldet, ob etwas dazukam. */
export async function readGuide(ids: string[]): Promise<boolean> {
  const now = Date.now();
  // Leer kann auch heißen, dass die Programmliste noch lädt.
  const missing = ids.filter((id) => now - (guide.get(id)?.at ?? 0) > (guide.get(id)?.shows.length ? GUIDE_MAX_AGE_MS : 5000));
  if (!missing.length) return false;
  const { result } = await api.guide(missing);
  for (const [id, shows] of Object.entries(result ?? {})) guide.set(id, { at: now, shows });
  return !!result;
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

/** Das normale Fernsehen; die Reihenfolge dieser Sender kennt man, die übrigen Pakete stehen von A bis Z. */
const FREE_TV = "dach";
/** Favoriten in ihrer Reihenfolge, zuletzt Geschautes, das normale Fernsehen (ohne Programm weiter hinten), dann alle übrigen. */
function arrange(sub: TvSub, sort: Sort): { ordered: Channel[]; front: Set<string> } {
  // Radio hat oben einen eigenen Reiter.
  const filtered = channels.filter((c) => (sub === "all" ? !c.radio : sub === "favorites" ? c.favorite && !c.radio : sub === "custom" ? c.pack === sub : c.kinds.includes(sub)));
  let ordered: Channel[];
  let frontSet = new Set<string>();
  if (sort === "name") {
    ordered = [...filtered].sort(byName);
  } else {
    const favs = filtered.filter((c) => c.favorite).sort(byFavOrder);
    const recent = filtered.filter((c) => !c.favorite && c.last > 0).sort((a, b) => b.last - a.last);
    const rest = filtered.filter((c) => !c.favorite && !c.last).sort((a, b) => Number(a.pack !== FREE_TV) - Number(b.pack !== FREE_TV) || (a.pack === FREE_TV ? Number(!a.now) - Number(!b.now) : byName(a, b)));
    frontSet = new Set([...favs, ...recent].map((c) => c.id));
    ordered = [...favs, ...recent, ...rest];
  }
  // Pluto und Samsung haben viele Sender beide.
  const seen = new Set<string>();
  if (sub !== "favorites") ordered = ordered.filter((c) => !seen.has(c.name.toLowerCase()) && seen.add(c.name.toLowerCase()));
  return { ordered, front: frontSet };
}
/** Wohin L2 und R2 springen: je Gruppe die Zeile, in der sie beginnt. Eine einzige Gruppe ist keine. */
export function tvGroups(sub: TvSub, sort: Sort): { id: string; row: number }[] {
  const { ordered, front } = arrange(sub, sort);
  const found = new Map<string, number>();
  ordered.forEach((c, row) => {
    const id = front.has(c.id) ? FRONT : sort === "recent" && c.pack === FREE_TV ? "TV" : letterOf(c.name);
    if (!found.has(id)) found.set(id, row);
  });
  const groups = [...found].map(([id, row]) => ({ id, row }));
  return groups.some((g) => g.id !== FRONT && g.id !== "TV") ? groups : [];
}
export const tvChannels = (sub: TvSub, sort: Sort) => arrange(sub, sort).ordered;
export function tvApps(sub: TvSub, sort: Sort): App[] {
  const { ordered, front } = arrange(sub, sort);
  const queue = ordered.map((c) => c.id);
  return ordered.map((c) => channelApp(c, front.has(c.id), queue));
}

/** Die Sender unter einer Taste des Radios. */
export const radioStations = (band: Band): Channel[] =>
  channels.filter((c) => c.radio && (band === "favoriten" ? c.favorite : c.band === band)).sort(band === "favoriten" ? byFavOrder : byName);
export async function playRadio(id: string): Promise<OnAir> {
  const { result, error: problem } = await api.radioPlay(id);
  if (!result) throw new Error(problem);
  return result;
}
export const stopRadio = () => void api.radioStop().catch((e) => console.error("[heimspiel] Radio", e));
export const radioOnAir = async (): Promise<OnAir> => (await api.radioState()).result ?? {};
export const peekRadio = async (id: string) => (await api.radioPeek(id)).result ?? null;

export const searchableChannels = (): App[] => {
  const queue = channels.map((c) => c.id);
  return channels.map((c) => channelApp(c, false, queue, true));
};

export const isChannelRunning = (id: string) => isJobRunning(`tv:${id}`);

export async function playChannel(ch: { id: string; name: string }, queue?: string[], fromGuide = false) {
  tvPlace.guide = fromGuide;
  tvPlace.id = ch.id;
  if (queue) tvPlace.queue = queue;
  const channel = (tvPlace.queue?.indexOf(ch.id) ?? -1) + 1 || undefined;
  await startJob("tv", `tv:${ch.id}`, ch.name, () => api.launch(ch.id, tvPlace.queue), { channel });
}

const START_DELAY_MS = 7000;
const SAVED_MS = 1000;
let timer = 0;
let watch: { unregister?: () => void } | undefined;

/** Die Übersicht steht nach dem Schauen auf dem Sender, auf den man zuletzt umgeschaltet hat. */
function followLast() {
  const last = channels.reduce<Channel | undefined>((a, c) => (c.last > (a?.last ?? 0) ? c : a), undefined);
  if (!last) return;
  Object.assign(guidePlace, { id: last.id, at: undefined, from: undefined });
  changed();
}
export function startTv() {
  timer = window.setTimeout(() => void loadTv(), START_DELAY_MS);
  watch = SteamClient.GameSessions.RegisterForAppLifetimeNotifications((n: { bRunning: boolean }) => {
    if (!n.bRunning && started.page === "tv") window.setTimeout(() => void loadTv(false).then(followLast), SAVED_MS);
  });
}

export function stopTv() {
  window.clearTimeout(timer);
  watch?.unregister?.();
}
