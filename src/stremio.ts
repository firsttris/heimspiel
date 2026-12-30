// Filme und Serien aus Stremio (mit Real-Debrid / HTTP-Streams), unter „Filme & Serien“. Gespielt werden sie mit mpv (py/film.py).
import { callable, toaster } from "@decky/api";
import { Navigation } from "@decky/ui";
import { useEffect, useState } from "react";

import { FILM_ROUTE, Lookup, filmPlace, lookupTitle, minutes, themeOf } from "./filme";
import type { Info } from "./info";
import { type Own, pseudo } from "./konsolen";
import type { Folge, Quelle } from "./quelle";
import { type Job, isJobRunning, startJob, started } from "./start";
import type { App, Sort } from "./steam";

declare const SteamClient: any;

export type StremioKind = "movie" | "series";
export type StremioSub = "stremio" | "discover-movie" | "discover-series";

export interface StremioTitle {
  id: string;
  kind: StremioKind;
  title: string;
  year: number | null;
  poster: string | null;
  backdrop: string | null;
  genres: string[];
  runtime: number | null;
  rating: number | null;
  overview: string | null;
  inLibrary?: boolean;
  /** Seit wann in der Bibliothek, in Sekunden. */
  added?: number;
  /** Wann zuletzt gesehen, falls man noch darin steckt, sonst 0. */
  watching?: number;
  /** Nummer in Namarr, falls schon einmal nachgeschlagen. */
  titleId?: number;
}
export interface StremioEpisode extends Folge { videoId: string }
export interface StremioDetails extends StremioTitle {
  trailer: string | null;
  seasons?: { season: number; episodes: StremioEpisode[] }[];
}
export interface StremioStream {
  id: string;
  addon: string;
  label: string;
  detail: string;
  resolution: string;
  hdr: string;
  size: string;
  german: boolean;
}
export interface StremioStand {
  id: string;
  videoId: string;
  last: number;
  position: number;
  duration: number;
  seen: boolean;
}
interface Shelf { set: boolean; library: StremioTitle[]; movies: StremioTitle[]; series: StremioTitle[]; stands: StremioStand[]; error?: string }
type Answer<T> = Promise<{ result?: T; error?: string }>;

const api = {
  setup: callable<[email: string | null, password: string | null, logout: boolean, refresh: boolean], { result?: { set: boolean; email: string; addons: number }; error?: string }>("stremio_setup"),
  home: callable<[cached: boolean], Awaited<Answer<Shelf>>>("stremio_home"),
  sync: callable<[], Awaited<Answer<Shelf>>>("stremio_sync"),
  search: callable<[text: string], Awaited<Answer<StremioTitle[]>>>("stremio_search"),
  details: callable<[kind: StremioKind, id: string], Awaited<Answer<StremioDetails>>>("stremio_details"),
  streams: callable<[kind: StremioKind, videoId: string], Awaited<Answer<StremioStream[]>>>("stremio_streams"),
  library: callable<[kind: StremioKind, id: string, add: boolean], Awaited<Answer<Shelf>>>("stremio_library"),
  mark: callable<[kind: StremioKind, id: string, videoId: string, seen: boolean], Awaited<Answer<Shelf>>>("stremio_mark"),
  launch: callable<[kind: StremioKind, id: string, videoId: string, stream: string | null, name: string, again: boolean], Job>("stremio_launch"),
  trailer: callable<[id: string, name: string, url: string], Job>("stremio_trailer"),
};

export const STREMIO_ROUTE = "/heimspiel/stremio";
export const STREMIO_SUBS: { id: StremioSub; label: string }[] = [
  { id: "stremio", label: "Stremio" },
  { id: "discover-movie", label: "Entdecken: Filme" },
  { id: "discover-series", label: "Entdecken: Serien" },
];
export const isStremioSub = (sub: string): sub is StremioSub => STREMIO_SUBS.some((s) => s.id === sub);
/** Wie in filme.ts. */
const NEW_MAX = 30;
const WATCHING_MAX = 20;

let shelf: Shelf = { set: false, library: [], movies: [], series: [], stands: [] };
let error: string | undefined;
let waiting = true;
let loading = false;
let version = 0;
export const stremioPlace: { title?: StremioTitle } = {};
const listeners = new Set<() => void>();
const changed = () => {
  version += 1;
  listeners.forEach((l) => l());
};
const count = () => shelf.library.length + shelf.movies.length + shelf.series.length;

export function useStremio() {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return { set: shelf.set, version, error, waiting: waiting && !count() };
}

const standsOf = (id: string) => shelf.stands.filter((s) => s.id === id);
const standOf = (videoId: string) => shelf.stands.find((s) => s.videoId === videoId);

function keep({ result, error: problem }: Awaited<Answer<Shelf>>) {
  error = result?.error ?? problem;
  if (result) shelf = result;
  changed();
}

/** Ohne `fresh` nur melden, was geschaut wurde, und den gemerkten Stand zeigen. */
export async function loadStremio(fresh = true) {
  try {
    if (!count()) keep(await api.home(true));
    if (!fresh) return keep(await api.sync());
    if (loading) return;
    loading = true;
    try {
      if (shelf.set) keep(await api.home(false));
    } finally {
      loading = false;
      waiting = false;
      changed();
    }
  } catch (e) {
    console.error("[heimspiel] Stremio", e);
    waiting = false;
    changed();
  }
}

export async function setupStremio(email: string | null, password: string | null, logout = false, refresh = false) {
  const { result, error: problem } = await api.setup(email, password, logout, refresh);
  if (!result) throw new Error(problem);
  if (logout || email !== null || refresh) {
    shelf = { set: result.set, library: [], movies: [], series: [], stands: [] };
    waiting = result.set;
    changed();
    if (result.set) void loadStremio();
  }
  return result;
}

const status = (t: StremioTitle, episodes?: number) =>
  [t.year, t.kind === "movie" ? (t.runtime ? minutes(t.runtime) : "") : episodes ? `${episodes} ${episodes === 1 ? "Folge" : "Folgen"}` : "", t.genres.slice(0, 3).join(", ")].filter(Boolean).join("  ·  ");

const EMPTY: Info = { text: "", about: [], tags: [], developer: "", publisher: "", release: "", languages: "", shots: [], trailers: [], features: [], notes: [], devices: [], minimum: [], recommended: [] };

function open(t: StremioTitle) {
  stremioPlace.title = t;
  Navigation.Navigate(STREMIO_ROUTE);
}

/** `mixed`: steht neben Spielen und muss zeigen, was es ist. */
function stremioApp(t: StremioTitle, front: boolean, mixed = false): App {
  const stand = standsOf(t.id)[0];
  const series = t.kind === "series";
  const own: Own = {
    covers: t.poster ? [t.poster] : [],
    heroes: [t.backdrop, t.poster].filter((x): x is string => !!x),
    logos: [],
    status: status(t),
    action: "Ansehen",
    badge: mixed ? `${series ? "Serie" : "Film"}  ·  Stremio` : series && t.added !== undefined ? "Serie" : undefined,
    front,
    direct: true,
    progress: !series && stand && !stand.seen && stand.duration ? stand.position / stand.duration : undefined,
    seen: !series && stand?.seen,
    info: async () => ({ ...EMPTY, text: t.overview ?? (await stremioDetails(t.kind, t.id)).overview ?? "", tags: t.genres }),
    open: () => open(t),
    play: () => open(t),
  };
  return pseudo(`stremio:${t.kind}:${t.id}`, t.title, own);
}

const byTitle = (a: StremioTitle, b: StremioTitle) => a.title.localeCompare(b.title, "de", { sensitivity: "base", numeric: true });

/** Die eigene Bibliothek wie bei Namarr: vorn, was man gerade schaut und was neu ist. Entdecken bleibt in der Reihenfolge des Katalogs. */
export function stremioApps(sub: StremioSub, sort: Sort): App[] {
  const list = sub === "discover-movie" ? shelf.movies : sub === "discover-series" ? shelf.series : shelf.library;
  if (sort === "name") return [...list].sort(byTitle).map((t) => stremioApp(t, false));
  if (sub !== "stremio") return list.map((t) => stremioApp(t, false));
  const wanted = [...list].sort(byTitle);
  const now = wanted.filter((t) => t.watching).sort((a, b) => b.watching! - a.watching!).slice(0, WATCHING_MAX);
  const fresh = wanted.filter((t) => !now.includes(t)).sort((a, b) => (b.added ?? 0) - (a.added ?? 0)).slice(0, NEW_MAX);
  const front = new Set([...now, ...fresh]);
  return [...[...front].map((t) => stremioApp(t, true)), ...wanted.filter((t) => !front.has(t)).map((t) => stremioApp(t, false))];
}

/** `owned`: derselbe Titel aus Namarr; dann steht nur dieser in den Treffern. */
export async function searchStremio(text: string, owned: (t: StremioTitle) => App | undefined): Promise<{ apps: App[]; error?: string }> {
  if (text.trim().length < 2) return { apps: [] };
  const { result, error: problem } = await api.search(text);
  return { apps: (result ?? []).map((t) => owned(t) ?? stremioApp(t, false, true)), error: problem };
}

export async function stremioDetails(kind: StremioKind, id: string): Promise<StremioDetails> {
  const { result, error: problem } = await api.details(kind, id);
  if (!result) throw new Error(problem);
  return result;
}

async function streams(kind: StremioKind, videoId: string): Promise<StremioStream[]> {
  const { result, error: problem } = await api.streams(kind, videoId);
  if (!result) throw new Error(problem);
  return result;
}

/** Was Namarr weiß, geht vor; was fehlt, bleibt von Stremio. */
function merge(details: StremioDetails, more?: Lookup) {
  const imdb = details.rating ? { value: details.rating, votes: null } : null;
  const ratings = { rottenTomatoes: null, metacritic: null, tmdb: null, ...more?.ratings, imdb: more?.ratings?.imdb ?? imdb };
  return {
    ...details,
    overview: more?.overview || details.overview,
    genres: more?.genres?.length ? more.genres : details.genres,
    runtime: more?.runtime || details.runtime,
    trailer: more?.trailer || details.trailer,
    ratings,
    theme: !!more?.theme,
  };
}

/** Die Seite eines Titels aus Stremio. */
export function useStremioQuelle(t: StremioTitle): Quelle<StremioEpisode> {
  const { kind, id } = t;
  const [details, setDetails] = useState<StremioDetails>();
  const [more, setMore] = useState<Lookup>();
  const [error, setError] = useState<string>();
  const [best, setBest] = useState<StremioStream | null>();
  const [kept, setKept] = useState<boolean>();
  const { version } = useStremio();
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));

  useEffect(() => {
    let alive = true;
    stremioDetails(kind, id).then((d) => alive && setDetails(d), (e) => alive && fail(e));
    // Die Seite wartet nie auf Namarr, seine Angaben kommen nach.
    if (/^tt\d+$/.test(id)) void lookupTitle(kind, id, (l) => alive && setMore(l)).catch((e) => console.error("[heimspiel] Namarr", e));
    if (kind === "movie") streams(kind, id).then((s) => alive && setBest(s[0] ?? null), () => alive && setBest(null));
    void loadStremio(false);
    return () => void (alive = false);
  }, [kind, id]);

  const full = details && merge(details, more);
  const title = full ?? t;
  const videoId = (e?: StremioEpisode) => e?.videoId ?? id;
  const newest = standsOf(id)[0];
  const at = full?.seasons?.flatMap((s) => s.episodes).find((e) => e.videoId === newest?.videoId);
  const resume = (e?: StremioEpisode) => {
    const s = standOf(videoId(e));
    return s && !s.seen ? s.position : 0;
  };
  const apply = async (call: Answer<Shelf>, title: string) => {
    const answer = await call;
    if (!answer.result) return void toaster.toast({ title, body: answer.error });
    keep(answer);
  };
  const inLibrary = kept ?? details?.inLibrary ?? !!t.inLibrary;
  const job = (key: string, name: string, prepare: () => Promise<Job>) => {
    stremioPlace.title = t;
    return startJob("stremio", key, name, prepare);
  };

  return {
    head: { title: title.title, year: title.year, poster: title.poster, backdrops: title.backdrop ? [title.backdrop] : [] },
    details: full,
    error,
    version,
    status: status(title, full?.seasons?.filter((s) => s.season).reduce((n, s) => n + s.episodes.length, 0)),
    last: at && { season: at.season, episode: at.episode, watched: newest.seen },
    standOf: (e) => {
      const s = standOf(videoId(e));
      return s && { position: s.seen || !s.position ? null : s.position, duration: s.duration, watched: s.seen };
    },
    resume,
    playable: (e) => kind === "movie" || !!e,
    running: (e) => isJobRunning(`stremio:${videoId(e)}`),
    play: (e, name, again, choice) => job(`stremio:${videoId(e)}`, name, () => api.launch(kind, id, videoId(e), choice ?? null, name, !!again)),
    markSeen: (e, seen) => void apply(api.mark(kind, id, videoId(e), seen), "Nicht gemerkt"),
    trailerRunning: () => isJobRunning(`trailer:${id}`),
    playTrailer: (url) => void job(`trailer:${id}`, `${title.title}  ·  Trailer`, () => api.trailer(id, `${title.title}  ·  Trailer`, url)),
    music: more?.theme ? () => themeOf(`${kind}-${id}`) : undefined,
    facts: () => {
      if (kind !== "movie" || best === undefined) return [];
      if (!best) return [["Quelle", "Keine direkte gefunden"]];
      return ([["Bild", [best.resolution, best.hdr].filter(Boolean).join("  ·  ")], ["Ton", best.german ? "Deutsch" : ""], ["Größe", best.size], ["Quelle", best.addon]] as [string, string][]).filter(([, v]) => v);
    },
    choices: (e) => streams(kind, videoId(e)),
    // Erst mit den Einzelheiten weiß Heimspiel, was in den Eintrag gehört.
    star: details && {
      on: inLibrary,
      toggle: () => {
        setKept(!inLibrary);
        void api.library(kind, id, !inLibrary).then((answer) => {
          if (answer.result) return keep(answer);
          setKept(inLibrary);
          toaster.toast({ title: "Bibliothek nicht geändert", body: answer.error });
        });
      },
    },
    collection: more?.titleId != null ? () => ((filmPlace.id = more.titleId!), Navigation.Navigate(FILM_ROUTE)) : undefined,
  };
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
