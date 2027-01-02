// Filme und Serien aus Stremio (mit Real-Debrid / HTTP-Streams), unter „Filme & Serien“. Gespielt werden sie mit mpv (py/film.py).
import { FaUndo } from "react-icons/fa";
import { callable, toaster } from "@decky/api";
import { Navigation } from "@decky/ui";
import { useEffect, useState } from "react";

import type { About, Inside, Knopf } from "./Regal";
import { filmCase, seasonCase, seriesCase } from "./cases";
import { FILM_ROUTE, Lookup, clock, filmPlace, lookupTitle, minutes, ownedFilm, playName, ratingsOf, seasonName, themeOf, trailerOf, watchingFilms } from "./filme";
import type { Info } from "./info";
import { type Own, pseudo } from "./konsolen";
import type { Folge, Quelle } from "./quelle";
import { type Job, isJobRunning, startJob, started } from "./start";
import type { App } from "./steam";

declare const SteamClient: any;

export type StremioKind = "movie" | "series";
export type StremioSub = "watching" | "discover-movie" | "discover-series";
/** Was die Reihen zeigen. */
export type Kinds = "all" | StremioKind;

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
  /** Erscheinungstag, bei Serien der ersten Folge. */
  released?: string | null;
  /** Die neueste Folge unter „Neue Folgen“. */
  fresh?: { season: number; episode: number; title: string | null; airDate: string };
  inLibrary?: boolean;
  /** Seit wann in der Bibliothek, in Sekunden. */
  added?: number;
  /** Wann zuletzt gesehen, falls man noch darin steckt, sonst 0. */
  watching?: number;
  /** Nummer in Namarr, falls schon einmal nachgeschlagen. */
  titleId?: number;
}
export interface StremioEpisode extends Folge {
  videoId: string;
}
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
interface Shelf {
  set: boolean;
  library: StremioTitle[];
  fresh: StremioTitle[];
  stands: StremioStand[];
  error?: string;
}
/** Je Reihe die Nummern ihrer Titel, die beliebtesten zuerst. */
interface Lists {
  rows: { id: string; title: string; movie: number[]; series: number[] }[];
  titles: StremioTitle[];
}
type Answer<T> = Promise<{ result?: T; error?: string }>;

const api = {
  setup: callable<[email: string | null, password: string | null, logout: boolean, refresh: boolean], { result?: { set: boolean; email: string; addons: number }; error?: string }>("stremio_setup"),
  home: callable<[cached: boolean], Awaited<Answer<Shelf>>>("stremio_home"),
  sync: callable<[], Awaited<Answer<Shelf>>>("stremio_sync"),
  discover: callable<[cached: boolean], Awaited<Answer<Lists>>>("stremio_discover"),
  search: callable<[text: string], Awaited<Answer<StremioTitle[]>>>("stremio_search"),
  details: callable<[kind: StremioKind, id: string], Awaited<Answer<StremioDetails>>>("stremio_details"),
  streams: callable<[kind: StremioKind, videoId: string], Awaited<Answer<StremioStream[]>>>("stremio_streams"),
  library: callable<[kind: StremioKind, id: string, add: boolean], Awaited<Answer<Shelf>>>("stremio_library"),
  mark: callable<[kind: StremioKind, id: string, videoId: string, seen: boolean], Awaited<Answer<Shelf>>>("stremio_mark"),
  launch: callable<[kind: StremioKind, id: string, videoId: string, stream: string | null, name: string, again: boolean], Job>("stremio_launch"),
  trailer: callable<[id: string, name: string, url: string], Job>("stremio_trailer"),
};

export const STREMIO_ROUTE = "/heimspiel/stremio";
/** Steht vor den Titeln aus Namarr und zeigt Angefangenes von dort und aus Stremio. */
export const WATCHING_SUB: { id: StremioSub; label: string } = { id: "watching", label: "Weiterschauen" };
export const STREMIO_SUBS: { id: StremioSub; label: string }[] = [
  { id: "discover-movie", label: "Filme entdecken" },
  { id: "discover-series", label: "Serien entdecken" },
];
export const isStremioSub = (sub: string): sub is StremioSub => sub === WATCHING_SUB.id || STREMIO_SUBS.some((s) => s.id === sub);
export const REIHE_STREMIO_ROUTE = "/heimspiel/stremio-reihe";
const WATCHING_MAX = 20;
/** So viele Titel stehen in einer Reihe, alle zeigt ihre eigene Seite. */
const ROW_MAX = 25;
/** So oft fragt Heimspiel höchstens nach neuen Listen. */
const LISTS_MS = 30 * 60_000;

let shelf: Shelf = { set: false, library: [], fresh: [], stands: [] };
let lists: Lists = { rows: [], titles: [] };
let listsAt = 0;
let listsError: string | undefined;
let listsWaiting = true;
let error: string | undefined;
let waiting = true;
let loading = false;
let version = 0;
/** `kinds`: Auswahl bei den eigenen Titeln; `rowKinds`: auf der Seite einer Reihe. */
export const stremioPlace: { title?: StremioTitle; row?: string; kinds: Kinds; rowKinds: Kinds } = { kinds: "all", rowKinds: "all" };
const listeners = new Set<() => void>();
const changed = () => {
  version += 1;
  listeners.forEach((l) => l());
};
const count = () => shelf.library.length + shelf.fresh.length;

export function useStremio() {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return { set: shelf.set, version, error, waiting: waiting && !count(), listsError, listsWaiting: listsWaiting && !lists.rows.length };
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

/** Die Listen unter „Entdecken“: erst die gemerkten, dann frische. */
export async function loadLists() {
  if (!shelf.set || (listsAt && Date.now() - listsAt < LISTS_MS)) return;
  listsAt = Date.now();
  const take = ({ result, error: problem }: Awaited<Answer<Lists>>) => {
    listsError = problem;
    if (result) lists = result;
    if (problem) listsAt = 0;
    changed();
  };
  try {
    if (!lists.rows.length) take(await api.discover(true));
    take(await api.discover(false));
  } catch (e) {
    listsAt = 0;
    console.error("[heimspiel] Stremio", e);
  } finally {
    listsWaiting = false;
    changed();
  }
}

export async function setupStremio(email: string | null, password: string | null, logout = false, refresh = false) {
  const { result, error: problem } = await api.setup(email, password, logout, refresh);
  if (!result) throw new Error(problem);
  if (logout || email !== null || refresh) {
    shelf = { set: result.set, library: [], fresh: [], stands: [] };
    lists = { rows: [], titles: [] };
    listsAt = 0;
    listsWaiting = true;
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

/** Dieselben Bilder gibt es auch auf einem Server, der sie für 3D-Grafik freigibt. */
const drawable = (url: string) => url.replace("//images.metahub.space/", "//live.metahub.space/");

/** So viele Staffeln hat eine Serie; Stremio sagt es erst mit den Einzelheiten. */
const seasonCount = new Map<string, number>();
const SEASONS_GUESS = 3;

/** Was in der Hülle steckt: ein Film, oder im Schuber die Staffeln mit ihren Folgen. */
async function stremioInside(t: StremioTitle, covers: { small: string[]; large: string[] }): Promise<Inside> {
  const details = await stremioDetails(t.kind, t.id);
  let more: Lookup | undefined;
  const loading = /^tt\d+$/.test(t.id) ? lookupTitle(t.kind, t.id, (l) => void (more = l)).catch((e) => console.error("[heimspiel] Namarr", e)) : undefined;
  const all = () => merge(details, more);
  const pictures = [details.backdrop ?? t.backdrop, details.poster ?? t.poster].filter((x): x is string => !!x).map(drawable);
  const launch = (videoId: string, name: string, again: boolean) => () => {
    stremioPlace.title = t;
    return startJob("stremio", `stremio:${videoId}`, name, () => api.launch(t.kind, t.id, videoId, null, name, again));
  };
  const actions = (videoId: string, name: string, short = ""): Pick<About, "screen" | "buttons" | "trailer" | "media"> => {
    const s = standOf(videoId);
    const from = s && !s.seen ? s.position : 0;
    const { trailer } = all();
    const buttons: Knopf[] = [{ label: `${isJobRunning(`stremio:${videoId}`) ? "Fortsetzen" : from ? "Weiterschauen" : "Abspielen"}  ${short}`.trim(), starts: true, run: launch(videoId, name, false) }];
    if (from) buttons.push({ label: "Von vorn", icon: FaUndo, starts: true, run: launch(videoId, name, true) });
    const title = `${t.title}  ·  Trailer`;
    return {
      buttons,
      ...trailerOf(trailer, pictures[0], isJobRunning(`trailer:${t.id}`), () => ((stremioPlace.title = t), startJob("stremio", `trailer:${t.id}`, title, () => api.trailer(t.id, title, trailer!)))),
    };
  };
  const mark = (videoId: string, seen: boolean) => () => void api.mark(t.kind, t.id, videoId, seen).then((a) => (a.result ? keep(a) : toaster.toast({ title: "Nicht gemerkt", body: a.error })));
  const seenText = (s?: StremioStand) => (s?.seen ? "Gesehen" : s?.position ? `bei ${clock(s.position)}` : "");
  const base = { ...covers, name: t.title, genre: t.genres[0] };
  const shared = { backdrop: pictures, loading, music: undefined as Inside["music"] };
  if (t.kind === "movie") {
    return {
      ...shared,
      list: [
        {
          item: { ...base, case: filmCase(t.title, t.year) },
          title: t.title,
          label: [t.year, all().runtime && minutes(all().runtime!)].filter(Boolean).join("  ·  "),
          lines: () => [],
          text: () => all().overview ?? "",
          facts: () => (all().genres.length ? [["Genre", all().genres.slice(0, 3).join(", ")]] : []),
          first: () => 0,
          about: () => {
            const s = standOf(t.id);
            return {
              ...actions(t.id, t.title),
              title: t.title,
              episode: "",
              seen: s?.seen,
              toggleSeen: mark(t.id, !s?.seen),
              status: [status(all()), seenText(s)].filter(Boolean).join("  ·  "),
              text: all().overview ?? "",
              pictures,
              ratings: ratingsOf(all().ratings),
            };
          },
          open: () => open(t),
        },
      ],
    };
  }
  // Extras stehen hinten.
  const seasons = (details.seasons ?? []).filter((s) => s.episodes.length).sort((a, b) => (a.season || Infinity) - (b.season || Infinity));
  seasonCount.set(t.id, seasons.filter((s) => s.season).length);
  const last = standsOf(t.id)[0];
  return {
    ...shared,
    at: Math.max(
      0,
      seasons.findIndex((s) => s.episodes.some((e) => e.videoId === last?.videoId)),
    ),
    list: seasons.map(({ season, episodes }) => ({
      item: { ...base, label: seasonName(season), case: seasonCase(t.title, t.year) },
      title: t.title,
      label: seasonName(season),
      lines: () =>
        episodes.map((e) => {
          const s = standOf(e.videoId);
          return { n: String(e.episode), text: e.title ?? `Folge ${e.episode}`, seen: s?.seen, part: s && !s.seen && s.position && s.duration ? s.position / s.duration : undefined };
        }),
      // Die angefangene Folge, sonst die erste, die noch fehlt.
      first: () => {
        const stands = episodes.map((e) => standOf(e.videoId));
        const on = stands.findIndex((s) => s && !s.seen && s.position);
        return Math.max(0, on >= 0 ? on : stands.findIndex((s) => !s?.seen));
      },
      about: (i) => {
        const e = episodes[i];
        const s = standOf(e.videoId);
        return {
          ...actions(e.videoId, playName(t.title, e), e.season ? `S${e.season} F${e.episode}` : ""),
          title: t.title,
          episode: `${e.episode}. ${e.title ?? `Folge ${e.episode}`}`,
          seen: s?.seen,
          toggleSeen: mark(e.videoId, !s?.seen),
          status: [seasonName(season), e.airDate && new Date(`${e.airDate.slice(0, 10)}T12:00`).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" }), e.runtime && minutes(e.runtime), seenText(s)]
            .filter(Boolean)
            .join("  ·  "),
          text: e.overview || all().overview || "",
          pictures: e.still ? [e.still, ...pictures] : pictures,
          ratings: ratingsOf(all().ratings),
        };
      },
      open: () => open(t),
    })),
  };
}

/** `mixed`: steht neben Spielen und muss zeigen, was es ist. */
function stremioApp(t: StremioTitle, front: boolean, mixed = false): App {
  const stand = standsOf(t.id)[0];
  const series = t.kind === "series";
  const covers = t.poster ? { small: [drawable(t.poster)], large: [drawable(t.poster).replace("/poster/small/", "/poster/medium/"), drawable(t.poster)] } : { small: [], large: [] };
  const own: Own = {
    covers: t.poster ? [t.poster] : [],
    heroes: [t.backdrop, t.poster].filter((x): x is string => !!x).map(drawable),
    logos: [],
    status: status(t),
    action: "Ansehen",
    badge: mixed ? `${series ? "Serie" : "Film"}  ·  Stremio` : series && t.added !== undefined ? "Serie" : undefined,
    front,
    direct: true,
    progress: !series && stand && !stand.seen && stand.duration ? stand.position / stand.duration : undefined,
    seen: !series && stand?.seen,
    info: async () => ({ ...EMPTY, text: t.overview ?? (await stremioDetails(t.kind, t.id)).overview ?? "", tags: t.genres }),
    shelf: () => ({
      ...(t.poster ? covers : {}),
      case: series ? seriesCase(t.title, seasonCount.get(t.id) ?? SEASONS_GUESS, t.year) : filmCase(t.title, t.year),
      genre: t.genres[0],
      year: t.year ? String(t.year) : undefined,
      rating: t.rating ? t.rating.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : undefined,
    }),
    inside: () => stremioInside(t, covers),
    open: () => open(t),
    play: () => open(t),
  };
  return pseudo(`stremio:${t.kind}:${t.id}`, t.title, own);
}

const byTitle = (a: StremioTitle, b: StremioTitle) => a.title.localeCompare(b.title, "de", { sensitivity: "base", numeric: true });

export type Order = "new" | "popular" | "name";
export const ORDER_NAMES: Record<Order, string> = { new: "Neueste zuerst", popular: "Beliebteste zuerst", name: "Von A bis Z" };
export const KIND_NAMES: Record<Kinds, string> = { all: "Alles", movie: "Filme", series: "Serien" };
/** `split`: beim Stöbern nie beides zugleich. */
export const nextKinds = (k: Kinds, split = false): Kinds => (k === "all" ? "movie" : k === "movie" ? "series" : split ? "movie" : "all");
/** Wer stöbert, sucht einen Film oder eine Serie; die eigenen Titel stehen zusammen. */
export const kindsOf = (sub: StremioSub, own: Kinds): Kinds => (sub === "discover-movie" ? "movie" : sub === "discover-series" ? "series" : own);

export interface Row {
  id: string;
  title: string;
  apps: App[];
  /** Wie viele es insgesamt sind; nur bei Reihen mit eigener Seite. */
  total?: number;
}
const NEW = "neu";
const POPULAR = "beliebt";
const MINE = "meine";
/** Diese Anbieter stehen oben, weitere folgen, wie das Addon sie nennt. */
const FIRST = ["Netflix", "Apple TV+", "Disney+", "Prime Video"];
const rankOf = (name: string) => (FIRST.indexOf(name) + FIRST.length + 1) % (FIRST.length + 1);

const providers = () => lists.rows.filter((r) => r.id !== NEW && r.id !== POPULAR).sort((a, b) => rankOf(a.title) - rankOf(b.title));
const today = () => new Date().toLocaleDateString("sv-SE");
/** Ohne genauen Tag hinter allen Titeln desselben Jahres, die einen haben. */
const dateOf = (t: StremioTitle) => t.released ?? `${t.year ?? "0000"}-00-00`;
const wants = (kinds: Kinds, t: StremioTitle) => kinds === "all" || t.kind === kinds;
/** Die letzten Jahre einzeln, ältere als Jahrzehnt: so passt es an den Rand. */
function yearGroup(t: StremioTitle): string {
  const year = Number(dateOf(t).slice(0, 4));
  if (!year) return "?";
  return year > new Date().getFullYear() - 7 ? String(year) : `${String(year).slice(2, 3)}0er`;
}

/** Filme und Serien abwechselnd, jede Art in ihrer Reihenfolge. */
function mixed(movies: number[], series: number[]): StremioTitle[] {
  const out: number[] = [];
  for (let i = 0; i < Math.max(movies.length, series.length); i++) out.push(...[movies[i], series[i]].filter((n) => n !== undefined));
  return out.map((n) => lists.titles[n]);
}

/** Welche Reihenfolgen es auf der Seite einer Reihe gibt; die erste gilt am Anfang. */
export const ordersOf = (row: string): Order[] => (row === MINE ? ["name"] : row === NEW ? ["new", "name"] : row === POPULAR ? ["popular", "new", "name"] : ["new", "popular", "name"]);

function titlesOf(row: string, kinds: Kinds, order: Order): StremioTitle[] {
  const of = (id: string) => lists.rows.find((r) => r.id === id);
  const all = (): StremioTitle[] => {
    if (row === MINE) return shelf.library.filter((t) => t.inLibrary);
    const own = of(row);
    if (own) return mixed(own.movie, own.series);
    return row === NEW ? [...new Set(providers().flatMap((r) => [...r.movie, ...r.series]))].map((n) => lists.titles[n]) : [];
  };
  const found = all().filter((t) => wants(kinds, t));
  if (order === "name") return found.sort(byTitle);
  if (order === "popular") return found;
  // Angekündigtes ist noch nicht neu, sondern noch nicht da.
  const now = today();
  return found.filter((t) => dateOf(t) <= now).sort((a, b) => dateOf(b).localeCompare(dateOf(a)) || byTitle(a, b));
}

/** Ein Titel zum Stöbern. Liegt er in Namarr, führt er dorthin. */
function browseApp(t: StremioTitle, extra: { source?: string; group?: string; mixed?: boolean } = {}): App {
  const app = stremioApp(t, false);
  const mine = ownedFilm(t);
  const badge = mine ? "Auf dem Server" : (extra.source ?? (extra.mixed && t.kind === "series" ? "Serie" : ""));
  const from = mine?.own && { open: mine.own.open, play: mine.own.play, inside: mine.own.inside, progress: mine.own.progress, seen: mine.own.seen };
  return { ...app, own: { ...app.own!, text: t.overview ?? undefined, badge: badge || undefined, group: extra.group, ...from } };
}

const sourceOf = (t: StremioTitle) => {
  const at = lists.titles.indexOf(t);
  return providers().find((r) => r[t.kind].includes(at))?.title;
};

/** Eine Reihe auf ihrer eigenen Seite. */
export const rowApps = (row: string, kinds: Kinds, order: Order): App[] =>
  titlesOf(row, kinds, order).map((t) => browseApp(t, { source: row === NEW ? sourceOf(t) : undefined, group: order === "new" ? yearGroup(t) : undefined, mixed: kinds === "all" }));

const shortDay = (day: string) => new Date(`${day}T12:00`).toLocaleDateString("de-DE", { day: "numeric", month: "long" });
function freshApp(t: StremioTitle): App {
  const app = stremioApp(t, false);
  const { season, episode, title, airDate } = t.fresh!;
  return { ...app, own: { ...app.own!, text: t.overview ?? undefined, badge: `S${season} F${episode}`, status: [`Staffel ${season}, Folge ${episode}`, title, `seit ${shortDay(airDate)}`].filter(Boolean).join("  ·  ") } };
}

/** Die Reihen mit eigener Seite, in der Reihenfolge von L1 und R1. */
export function openRows(mine: boolean): { id: string; title: string }[] {
  if (mine) return [{ id: MINE, title: "Meine Liste" }];
  if (!lists.rows.length) return [];
  const popular = lists.rows.find((r) => r.id === POPULAR);
  const all = providers();
  return [{ id: NEW, title: all.length ? "Neu bei allen" : "Neu" }, ...all, ...(popular ? [{ id: POPULAR, title: "Beliebt überall" }] : [])];
}
export const isMine = (row: string) => row === MINE;

/** Alles, was gerade zu sehen ist; leere Reihen fallen weg. */
export function stremioRows(sub: StremioSub, kinds: Kinds): Row[] {
  const rows: Row[] = openRows(sub === "watching").map(({ id, title }) => {
    const [order] = ordersOf(id);
    const found = titlesOf(id, kinds, order);
    return { id, title, total: found.length, apps: found.slice(0, ROW_MAX).map((t) => browseApp(t, { source: id === NEW ? sourceOf(t) : undefined, mixed: kinds === "all" })) };
  });
  if (sub === "watching") {
    // Hier und dort angefangen steht der Titel nur einmal da: wo man zuletzt war.
    const latest = new Map<number, { app: App; at: number }>();
    const add = (key: number, app: App, at: number) => {
      const known = latest.get(key);
      if (!known || known.at < at) latest.set(key, { app, at });
    };
    for (const { app, kind, at } of watchingFilms()) if (kinds === "all" || kind === kinds) add(app.appid, app, at);
    for (const t of shelf.library) {
      if (!t.watching || !wants(kinds, t)) continue;
      const app = stremioApp(t, false);
      add(ownedFilm(t)?.appid ?? app.appid, app, t.watching);
    }
    const now = [...latest.values()].sort((a, b) => b.at - a.at).slice(0, WATCHING_MAX);
    const fresh = shelf.fresh.filter((t) => wants(kinds, t));
    rows.unshift({ id: "weiter", title: "Weiterschauen", apps: now.map((x) => x.app) }, { id: "folgen", title: "Neue Folgen", apps: fresh.map(freshApp) });
  }
  return rows.filter((r) => r.apps.length);
}

export function openRow(row: string, kinds: Kinds) {
  stremioPlace.row = row;
  stremioPlace.rowKinds = kinds;
  Navigation.Navigate(REIHE_STREMIO_ROUTE);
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
    stremioDetails(kind, id).then(
      (d) => alive && setDetails(d),
      (e) => alive && fail(e),
    );
    // Die Seite wartet nie auf Namarr, seine Angaben kommen nach.
    if (/^tt\d+$/.test(id)) void lookupTitle(kind, id, (l) => alive && setMore(l)).catch((e) => console.error("[heimspiel] Namarr", e));
    if (kind === "movie")
      streams(kind, id).then(
        (s) => alive && setBest(s[0] ?? null),
        () => alive && setBest(null),
      );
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
    status: status(
      title,
      full?.seasons?.filter((s) => s.season).reduce((n, s) => n + s.episodes.length, 0),
    ),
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
      return (
        [
          ["Bild", [best.resolution, best.hdr].filter(Boolean).join("  ·  ")],
          ["Ton", best.german ? "Deutsch" : ""],
          ["Größe", best.size],
          ["Quelle", best.addon],
        ] as [string, string][]
      ).filter(([, v]) => v);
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
