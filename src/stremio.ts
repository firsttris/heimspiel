// Filme und Serien aus Stremio (mit Real-Debrid / HTTP-Streams). Gespielt werden sie mit mpv (py/film.py).
import { callable } from "@decky/api";
import { Navigation } from "@decky/ui";
import { useEffect, useState } from "react";

import { minutes } from "./filme";
import type { Info } from "./info";
import { type Own, pseudo } from "./konsolen";
import { type Job, isJobRunning, startJob, started } from "./start";
import type { App, Sort } from "./steam";

declare const SteamClient: any;

export type StremioKind = "movie" | "series";
export type StremioSub = "library" | "movie" | "series";

export interface StremioTitle {
  id: string;
  kind: StremioKind;
  title: string;
  year: number | null;
  poster: string | null;
  backdrop: string | null;
  genres: string[];
  runtime: number | null;
  rating: string | null;
  overview: string | null;
  inLibrary?: boolean;
  mtime?: number;
}
export interface StremioEpisode {
  season: number;
  episode: number;
  videoId: string;
  title: string | null;
  airDate: string | null;
  overview: string | null;
  still: string | null;
}
export interface StremioDetails extends StremioTitle {
  seasons?: { season: number; episodes: StremioEpisode[] }[];
}
export interface StremioStream {
  url: string;
  addon: string;
  name: string;
  description: string;
  label: string;
  resolution: string;
  hdr: string;
  size: string;
  german: boolean;
  cached: boolean;
  headers: Record<string, string>;
  score: number;
}
export interface StremioStand {
  id: string;
  videoId: string;
  last: number;
  position: number;
  duration: number;
  seen: boolean;
}

const api = {
  setup: callable<[email: string | null, password: string | null, logout: boolean, refresh: boolean], { result?: { set: boolean; email: string; addons: number }; error?: string }>("stremio_setup"),
  home: callable<[cached: boolean], { result?: { set: boolean; library: StremioTitle[]; movies: StremioTitle[]; series: StremioTitle[]; stands: StremioStand[]; error?: string }; error?: string }>("stremio_home"),
  search: callable<[text: string], { result?: StremioTitle[]; error?: string }>("stremio_search"),
  details: callable<[kind: StremioKind, id: string], { result?: StremioDetails; error?: string }>("stremio_details"),
  streams: callable<[kind: StremioKind, videoId: string], { result?: StremioStream[]; error?: string }>("stremio_streams"),
  library: callable<[kind: StremioKind, id: string, title: string, poster: string | null, add: boolean], { result?: boolean; error?: string }>("stremio_library"),
  launch: callable<[kind: StremioKind, id: string, videoId: string, url: string, name: string, again: boolean, headers: Record<string, string>, poster: string | null, backdrop: string | null], Job>("stremio_launch"),
};

export const STREMIO_ROUTE = "/heimspiel/stremio";
export const STREMIO_SUBS: { id: StremioSub; label: string }[] = [
  { id: "library", label: "Bibliothek" },
  { id: "movie", label: "Filme" },
  { id: "series", label: "Serien" },
];

let library: StremioTitle[] = [];
let movies: StremioTitle[] = [];
let series: StremioTitle[] = [];
let stands: StremioStand[] = [];
let error: string | undefined;
let set = false;
let waiting = true;
let loading = false;
let version = 0;
export const stremioPlace: { kind?: StremioKind; id?: string; title?: StremioTitle } = {};
const listeners = new Set<() => void>();
const changed = () => {
  version += 1;
  listeners.forEach((l) => l());
};

export function useStremio() {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return { set, version, count: library.length + movies.length + series.length, error, waiting: waiting && !library.length && !movies.length && !series.length };
}

export const stremioStandOf = (videoId: string) => stands.find((s) => s.videoId === videoId);
export const stremioStandsOf = (id: string) => stands.filter((s) => s.id === id);
export const stremioTitleOf = (id: string) =>
  (stremioPlace.title?.id === id ? stremioPlace.title : undefined) ??
  library.find((t) => t.id === id) ??
  movies.find((t) => t.id === id) ??
  series.find((t) => t.id === id);

export async function loadStremio(fresh = true) {
  if (loading) return;
  loading = true;
  try {
    const hasData = library.length > 0 || movies.length > 0 || series.length > 0;
    for (const cached of [...(hasData && fresh ? [] : [true]), ...(fresh ? [false] : [])]) {
      const { result, error: problem } = await api.home(cached);
      error = result?.error ?? problem;
      if (result) {
        set = result.set;
        stands = result.stands;
        if (JSON.stringify(result.library) !== JSON.stringify(library)) library = result.library;
        if (JSON.stringify(result.movies) !== JSON.stringify(movies)) movies = result.movies;
        if (JSON.stringify(result.series) !== JSON.stringify(series)) series = result.series;
      }
      if (!cached || !set) waiting = false;
      changed();
    }
  } catch (e) {
    console.error("[heimspiel] Stremio", e);
    waiting = false;
    changed();
  } finally {
    loading = false;
  }
}

export async function setupStremio(email: string | null, password: string | null, logout = false, refresh = false) {
  const { result, error: problem } = await api.setup(email, password, logout, refresh);
  if (!result) throw new Error(problem);
  if (logout || email !== null || refresh) {
    library = [];
    movies = [];
    series = [];
    waiting = result.set;
    set = result.set;
    changed();
    if (result.set) void loadStremio();
  }
  return result;
}

export async function stremioDetails(kind: StremioKind, id: string): Promise<StremioDetails> {
  const { result, error: problem } = await api.details(kind, id);
  if (!result) throw new Error(problem);
  return result;
}

export async function stremioStreams(kind: StremioKind, videoId: string): Promise<StremioStream[]> {
  const { result, error: problem } = await api.streams(kind, videoId);
  if (!result) throw new Error(problem);
  return result;
}

export async function toggleStremioLibrary(t: StremioTitle, add: boolean): Promise<boolean> {
  const { result, error: problem } = await api.library(t.kind, t.id, t.title, t.poster, add);
  if (result === undefined) throw new Error(problem);
  void loadStremio(true);
  return result;
}

export const stremioStatus = (t: StremioTitle) =>
  [t.year, t.rating ? `★ ${t.rating}` : "", t.runtime ? minutes(t.runtime) : "", t.genres.slice(0, 3).join(", ")].filter(Boolean).join("  ·  ");

const EMPTY: Info = { text: "", about: [], tags: [], developer: "", publisher: "", release: "", languages: "", shots: [], trailers: [], features: [], notes: [], devices: [], minimum: [], recommended: [] };

const openStand = (t: StremioTitle) => stremioStandsOf(t.id)[0];

function stremioApp(t: StremioTitle, front: boolean, sub: StremioSub, mixed = false): App {
  const stand = openStand(t);
  const isSeries = t.kind === "series";
  const show = () => {
    stremioPlace.kind = t.kind;
    stremioPlace.id = t.id;
    stremioPlace.title = t;
    Navigation.Navigate(STREMIO_ROUTE);
  };
  const own: Own = {
    covers: t.poster ? [t.poster] : [],
    heroes: t.backdrop ? [t.backdrop] : t.poster ? [t.poster] : [],
    logos: [],
    status: stremioStatus(t),
    action: "Ansehen",
    badge: mixed ? (isSeries ? "Serie · Stremio" : "Stremio") : sub === "library" && isSeries ? "Serie" : undefined,
    front,
    direct: true,
    progress: !isSeries && stand && !stand.seen ? stand.position / stand.duration : undefined,
    seen: !isSeries && stand?.seen,
    info: async () => ({ ...EMPTY, text: t.overview ?? (await stremioDetails(t.kind, t.id)).overview ?? "", tags: t.genres }),
    open: show,
    play: show,
  };
  return pseudo(`stremio:${t.kind}:${t.id}`, t.title, own);
}

const byTitle = (a: StremioTitle, b: StremioTitle) => a.title.localeCompare(b.title, "de", { sensitivity: "base", numeric: true });

export function stremioApps(sub: StremioSub, sort: Sort): App[] {
  const list = sub === "movie" ? movies : sub === "series" ? series : library;
  if (sort === "name") return [...list].sort(byTitle).map((t) => stremioApp(t, false, sub));
  if (sub === "library") {
    const watching = list.filter((t) => openStand(t) && (t.kind === "series" || !openStand(t)!.seen)).sort((a, b) => openStand(b)!.last - openStand(a)!.last);
    const rest = list.filter((t) => !watching.includes(t));
    return [...watching.map((t) => stremioApp(t, true, sub)), ...rest.map((t) => stremioApp(t, false, sub))];
  }
  return list.map((t) => stremioApp(t, true, sub));
}

export async function searchStremio(text: string): Promise<{ apps: App[]; count: number; error?: string }> {
  if (!set || text.trim().length < 2) return { apps: [], count: 0 };
  const { result, error: problem } = await api.search(text);
  const items = result ?? [];
  return { apps: items.map((t) => stremioApp(t, false, "library", true)), count: items.length, error: problem };
}

export const isStremioRunning = (videoId: string) => isJobRunning(`stremio:${videoId}`);
export async function playStremio(t: StremioTitle, videoId: string, stream: StremioStream, name: string, again = false) {
  stremioPlace.kind = t.kind;
  stremioPlace.id = t.id;
  stremioPlace.title = t;
  await startJob("stremio", `stremio:${videoId}`, name, () => api.launch(t.kind, t.id, videoId, stream.url, name, again, stream.headers, t.poster, t.backdrop));
}

const START_DELAY_MS = 6500;
const SAVED_MS = 1000;
let timer = 0;
let watch: { unregister?: () => void } | undefined;
export function startStremio() {
  timer = window.setTimeout(() => void loadStremio(), START_DELAY_MS);
  watch = SteamClient.GameSessions.RegisterForAppLifetimeNotifications((n: { bRunning: boolean }) => {
    if (!n.bRunning && started.page === "stremio") window.setTimeout(() => void loadStremio(false), SAVED_MS);
  });
}
export function stopStremio() {
  window.clearTimeout(timer);
  watch?.unregister?.();
}
