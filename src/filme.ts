// Filme und Serien aus Namarr. Gespielt werden sie mit mpv (py/film.py), direkt aus der Datei auf dem Server.
import { FaUndo } from "react-icons/fa";
import { callable, toaster } from "@decky/api";
import { Navigation } from "@decky/ui";
import { useEffect, useState } from "react";

import type { About, Inside, Knopf } from "./Regal";
import { filmCase, seasonCase, seriesCase } from "./cases";
import type { Info } from "./info";
import { type Own, pseudo } from "./konsolen";
import type { Angaben, Folge, Quelle } from "./quelle";
import { type Job, isJobRunning, startJob, started } from "./start";
import type { App, Sort } from "./steam";

declare const SteamClient: any;

interface Title {
  id: number;
  kind: "movie" | "series";
  title: string;
  year: number | null;
  poster: string | null;
  backdrop: string | null;
  genres: string[];
  runtime: number | null;
  addedAt: string;
  episodes?: number;
  /** Diese drei nennt Namarr erst ab 0.9.3. */
  seasonCount?: number;
  rating?: number | null;
  quality?: string | null;
  /** Falls Namarr sie in der Liste nennt. */
  imdbId?: string | null;
}
interface Track {
  language: string;
  codec?: string;
  channels?: number | null;
  title?: string | null;
  external?: boolean;
}
export interface File {
  id: number;
  size: number;
  edition: string | null;
  part: number | null;
  duration: number | null;
  video: { codec: string | null; width: number | null; height: number | null; hdr: string | null } | null;
  audio: Track[];
  subtitles: Track[];
}
export interface Episode extends Folge {
  files: File[];
}
interface Voted {
  value: number;
  votes: number | null;
}
export interface Ratings {
  imdb: Voted | null;
  rottenTomatoes: number | null;
  metacritic: number | null;
  tmdb: Voted | null;
}
export interface Details extends Title {
  overview: string | null;
  /** YouTube-Adresse; wie die Bewertungen kennt Namarr sie erst ab 0.8. */
  trailer?: string | null;
  ratings?: Ratings;
  /** Ob Namarr Titelmusik dazu hat. */
  theme?: boolean;
  files?: File[];
  /** Eigene Cover der Staffeln nennt Namarr erst ab 0.9.3. */
  seasons?: { season: number; poster?: string | null; episodes: Episode[] }[];
}
/** Wie weit ein Film oder eine Folge gesehen ist, in Sekunden, auf allen Geräten. Ohne Stelle ist er gesehen oder ein Teil zu Ende. */
export interface Stand {
  titleId: number;
  season: number | null;
  episode: number | null;
  fileId: number;
  position: number | null;
  duration: number | null;
  watched: boolean;
  at: string;
}
export type FilmSub = "all" | "movie" | "series";
/** Was Namarr über einen Titel weiß, der nicht aus seiner Liste kommt. */
export interface Lookup extends Angaben {
  /** Gesetzt, wenn der Titel in der Sammlung liegt. */
  titleId: number | null;
  genres?: string[];
  runtime?: number | null;
}

const api = {
  titles: callable<[cached: boolean], { result?: { set: boolean; titles: Title[]; stands: Stand[]; error?: string }; error?: string }>("films"),
  details: callable<[id: number], { result?: Details; error?: string }>("film"),
  stands: callable<[], { result?: Stand[]; error?: string }>("film_stands"),
  mark: callable<[file: number, watched: boolean], { result?: Stand[]; error?: string }>("film_mark"),
  launch: callable<[title: number, file: number, name: string, start: number], Job>("film_launch"),
  trailer: callable<[title: number, name: string, url: string], Job>("film_trailer"),
  base: callable<[], string>("media_url"),
  lookup: callable<[kind: string, imdb: string, cached: boolean], { result?: Lookup | null; error?: string }>("film_lookup"),
  setup: callable<[url: string | null, token: string | null], { result?: { url: string; token: boolean }; error?: string }>("film_setup"),
};

export const FILM_ROUTE = "/heimspiel/film";
export const FILM_SUBS: { id: FilmSub; label: string }[] = [
  { id: "all", label: "Alles" },
  { id: "movie", label: "Filme" },
  { id: "series", label: "Serien" },
];
/** So viele neue Titel stehen vor dem Alphabet. */
const NEW_MAX = 30;
const WATCHING_MAX = 20;

let titles: Title[] = [];
/** Je Titel, zuletzt gesehenes zuerst. */
let stands = new Map<number, Stand[]>();
let error: string | undefined;
let set = false;
let waiting = true;
let loading = false;
let version = 0;
/** `season`: mit dieser Staffel öffnen. */
export const filmPlace: { id?: number; season?: number } = {};
const listeners = new Set<() => void>();
const changed = () => {
  version += 1;
  listeners.forEach((l) => l());
};

export function useFilme() {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return { set, version, count: titles.length, error, waiting: waiting && !titles.length };
}
export const titleOf = (id: number) => titles.find((t) => t.id === id);
export const standsOf = (title: number) => stands.get(title) ?? [];

function keepStands(all: Stand[]) {
  stands = new Map();
  for (const s of all) stands.set(s.titleId, [...(stands.get(s.titleId) ?? []), s]);
}
/** Meldet Namarr, was hier gesehen wurde, und holt, was andere Geräte gemeldet haben. */
async function loadStands() {
  const { result } = await api.stands();
  if (!result) return;
  keepStands(result);
  changed();
}
export async function markSeen(file: number, seen: boolean) {
  const { result, error: problem } = await api.mark(file, seen);
  if (!result) return void toaster.toast({ title: "Nicht gemerkt", body: problem });
  keepStands(result);
  changed();
}

/** Erst die gemerkte Liste, dann die aus Namarr. Ohne `fresh` bleibt es bei der gemerkten; wie weit etwas gesehen ist, wird immer gefragt. */
export async function loadFilms(fresh = true) {
  if (!fresh && titles.length) return loadStands();
  if (loading) return;
  loading = true;
  try {
    for (const cached of [...(titles.length && fresh ? [] : [true]), ...(fresh ? [false] : [])]) {
      const { result, error: problem } = await api.titles(cached);
      error = result?.error ?? problem;
      if (result) {
        set = result.set;
        keepStands(result.stands);
        // Bei zweitausend Titeln soll sich nur neu zeichnen, was sich geändert hat.
        if (JSON.stringify(result.titles) !== JSON.stringify(titles)) titles = result.titles;
      }
      if (!cached || !set) waiting = false;
      changed();
    }
    if (!fresh && set) await loadStands();
  } catch (e) {
    console.error("[heimspiel] Filme", e);
    waiting = false;
    changed();
  } finally {
    loading = false;
  }
}

export async function filmDetails(id: number): Promise<Details> {
  const { result, error: problem } = await api.details(id);
  if (!result) throw new Error(problem);
  return result;
}

export async function setupFilms(url: string | null, token: string | null) {
  const { result, error: problem } = await api.setup(url, token);
  if (!result) throw new Error(problem);
  if (url !== null) {
    titles = [];
    waiting = true;
    void loadFilms();
  }
  return result;
}

/** TMDBs Bilder in der Größe, die eine Kachel braucht; andere Quellen haben nur eine. */
const sized = (url: string | null, size: string) => (url ? [url.replace(/(image\.tmdb\.org\/t\/p\/)w\d+/, `$1${size}`)] : []);
export const backdrops = (t: Title) => sized(t.backdrop, "original");
export const stills = (e: Folge) => sized(e.still, "w500");

export const minutes = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} Std. ${min % 60 ? `${min % 60} Min.` : ""}`.trim() : `${min} Min.`);
export const clock = (s: number) => `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ""}${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, "0")}:${String(Math.floor(s) % 60).padStart(2, "0")}`;
export const filmStatus = (t: Title) => [t.year, t.kind === "series" ? `${t.episodes} ${t.episodes === 1 ? "Folge" : "Folgen"}` : t.runtime ? minutes(t.runtime) : "", t.genres.slice(0, 3).join(", ")].filter(Boolean).join("  ·  ");

const names = new Intl.DisplayNames("de", { type: "language", fallback: "code" });
function language(code: string): string {
  try {
    return code === "und" ? "" : (names.of(code) ?? code);
  } catch {
    return code;
  }
}
const list = (tracks: Track[]) => [...new Set(tracks.map((t) => language(t.language)))].filter(Boolean).join(", ");
const CODECS: Record<string, string> = { hevc: "HEVC", h265: "HEVC", h264: "H.264", avc: "H.264", av1: "AV1", vc1: "VC-1", mpeg2video: "MPEG-2", mpeg4: "MPEG-4", vp9: "VP9" };
/** „4K“, „1080p“ … nach der Breite, denn breite Filme haben weniger Zeilen. */
export function sharpness(f: File): string {
  const { width = 0, height = 0 } = f.video ?? {};
  if (!width || !height) return "";
  return width >= 3200 || height >= 1700 ? "4K" : width >= 1800 || height >= 1000 ? "1080p" : width >= 1200 || height >= 700 ? "720p" : `${height}p`;
}
/** Woran man mehrere Dateien desselben Films unterscheidet. */
export const fileLabel = (f: File) => [f.edition, sharpness(f), f.part ? `Teil ${f.part}` : ""].filter(Boolean).join("  ·  ");
export function fileFacts(f: File): [string, string][] {
  const { codec } = f.video ?? {};
  const hdr = f.video?.hdr === "DV" ? "Dolby Vision" : f.video?.hdr;
  const channels = Math.max(0, ...f.audio.map((a) => a.channels ?? 0));
  const sound = channels >= 8 ? "7.1" : channels >= 6 ? "5.1" : channels === 2 ? "Stereo" : "";
  return (
    [
      ["Bild", [sharpness(f), hdr, CODECS[codec?.toLowerCase() ?? ""] ?? codec?.toUpperCase()].filter(Boolean).join("  ·  ")],
      ["Ton", [list(f.audio), sound].filter(Boolean).join("  ·  ")],
      ["Untertitel", list(f.subtitles)],
      ["Größe", `${(f.size / 1e9).toLocaleString("de-DE", { maximumFractionDigits: 1 })} GB`],
    ] as [string, string][]
  ).filter(([, v]) => v);
}

/** `percent` macht die Skalen vergleichbar. */
export interface Rating {
  source: string;
  color: string;
  value: string;
  of: string;
  by: string;
  percent: number;
}
/** Was Zuschauer und Kritiker sagen; Quellen ohne Wert fehlen. */
export function ratingsOf(r?: Ratings): Rating[] {
  const one = (n: number) => n.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const crowd = (source: string, color: string, v?: Voted | null) => (v ? [{ source, color, value: one(v.value), percent: v.value * 10, of: "/ 10", by: `Zuschauer${v.votes ? ` (${v.votes.toLocaleString("de-DE")})` : ""}` }] : []);
  const critics = (source: string, color: string, of: string, n?: number | null) => (n == null ? [] : [{ source, color, value: String(n), percent: n, of, by: "Kritiker" }]);
  return [...crowd("IMDb", "#f5c518", r?.imdb), ...critics("Rotten Tomatoes", "#fa320a", "%", r?.rottenTomatoes), ...critics("Metacritic", "#66cc33", "/ 100", r?.metacritic), ...crowd("TMDB", "#01b4e4", r?.tmdb)];
}

/** `key`: Nummer in Namarr, oder „movie-tt…“ für einen fremden Titel. */
export const themeOf = async (key: number | string) => `${await api.base()}/musik/${key}`;

/** Erst das Gemerkte, dann frisch; ohne Namarr kommt nichts. */
export async function lookupTitle(kind: string, imdb: string, found: (l: Lookup) => void) {
  for (const cached of [true, false]) {
    const { result } = await api.lookup(kind, imdb, cached);
    if (result) found(result);
  }
}

/** Nur Buchstaben und Ziffern: So vergleichen sich Titel aus zwei Quellen. */
const plain = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^\p{L}\p{N}]/gu, "");
/** Derselbe Titel in der Sammlung: nach IMDb-Kennung, wo beide sie kennen, sonst nach Art, Jahr und Name. */
export function ownedFilm(t: { id: string; kind: string; title: string; year: number | null; titleId?: number }): App | undefined {
  const found = titles.find((x) => x.id === t.titleId || (x.imdbId && t.id.startsWith("tt") ? x.imdbId === t.id : x.kind === t.kind && x.year === t.year && plain(x.title) === plain(t.title)));
  return found && filmApp(found, false, "all", true);
}

const standOfEpisode = (title: number, e: Folge) => standsOf(title).find((s) => s.season === e.season && s.episode === e.episode);
/** So heißt eine Folge, während sie läuft. */
export const playName = (title: string, e: Folge) => `${title}  ·  ${e.season ? `S${e.season} F${e.episode}` : "Extra"}${e.title ? `  ${e.title}` : ""}`;
/** Bei mehreren Dateien die angefangene, nach einem zu Ende gesehenen Teil der nächste, sonst die erste. */
function fileOf(files: File[], stand?: Stand): File | undefined {
  const last = files.find((f) => f.id === stand?.fileId);
  if (!last || stand!.watched) return files[0];
  return stand!.position === null && last.part ? (files.find((f) => f.part === last.part! + 1) ?? files[0]) : last;
}
/** Ab wo es weitergeht; eine inzwischen kürzere Datei beginnt lieber von vorn. */
const resumeAt = (file?: File, stand?: Stand) => (file && stand?.position && (!file.duration || stand.position < file.duration) ? stand.position : 0);

/** Die Seite eines Titels aus Namarr. */
export function useNamarrQuelle(id: number): Quelle<Episode> {
  const [details, setDetails] = useState<Details>();
  const [error, setError] = useState<string>();
  const { version } = useFilme();
  useEffect(() => {
    let alive = true;
    filmDetails(id).then(
      (d) => alive && setDetails(d),
      (e) => alive && setError(e instanceof Error ? e.message : String(e)),
    );
    void loadFilms(false);
    return () => void (alive = false);
  }, [id]);
  const title = details ?? titleOf(id);
  const standOf = (e?: Episode) => (e ? standOfEpisode(id, e) : standsOf(id)[0]);
  const filesOf = (e?: Episode) => e?.files ?? details?.files ?? [];
  const fileFor = (e?: Episode) => fileOf(filesOf(e), standOf(e));
  return {
    head: title && { title: title.title, year: title.year, poster: title.poster, backdrops: backdrops(title) },
    details,
    error,
    season: filmPlace.season,
    version,
    status: title ? filmStatus(title) : "",
    last: standsOf(id).find((s) => s.watched || s.position !== null),
    standOf,
    resume: (e) => resumeAt(fileFor(e), standOf(e)),
    playable: (e) => !!fileFor(e),
    running: (e) => !!fileFor(e) && isFilmRunning(fileFor(e)!.id),
    play: (e, name, again) => playFilm(title!, fileFor(e)!, name, again ? 0 : resumeAt(fileFor(e), standOf(e))),
    markSeen: (e, seen) => {
      const file = e ? e.files[0] : fileFor();
      if (file) void markSeen(file.id, seen);
    },
    trailerRunning: () => !!title && isTrailerRunning(title),
    playTrailer: (url) => void playTrailer(title!, url),
    music: details?.theme ? () => themeOf(id) : undefined,
    versions: (e) => {
      const files = filesOf(e);
      const file = fileFor(e);
      return files.length > 1 ? files.filter((f) => f !== file).map((f) => ({ key: f.id, label: fileLabel(f) || "Andere Fassung", play: (name) => playFilm(title!, f, name) })) : [];
    },
    facts: () => {
      const file = fileFor();
      return file ? fileFacts(file) : [];
    },
  };
}

const EMPTY: Info = { text: "", about: [], tags: [], developer: "", publisher: "", release: "", languages: "", shots: [], trailers: [], features: [], notes: [], devices: [], minimum: [], recommended: [] };

const begun = (s?: Stand) => s?.position != null;
/** Worin man gerade steckt: ein angefangener Film oder eine Serie mit Folgen, die noch fehlen. */
function watching(t: Title): boolean {
  const all = standsOf(t.id);
  if (t.kind === "movie") return begun(all[0]);
  return all.some(begun) || (all.some((s) => s.watched) && all.filter((s) => s.watched && s.season).length < (t.episodes ?? 0));
}

/** Höchstens so groß, wie es auf der Hülle zu sehen ist. */
const boxCovers = (t: Pick<Title, "poster">) => ({ small: sized(t.poster, "w185"), large: sized(t.poster, "w500") });
const shortSharp = (q?: string | null) => (q === "2160p" ? "4K" : (q ?? undefined));
function filmShelf(t: Title) {
  const seasons = t.seasonCount ?? 0;
  return {
    ...boxCovers(t),
    genre: t.genres[0],
    case: t.kind === "series" ? seriesCase(t.title, seasons || Math.ceil((t.episodes ?? 0) / 12), t.year, shortSharp(t.quality)) : filmCase(t.title, t.year, shortSharp(t.quality)),
    year: t.year ? String(t.year) : undefined,
    facts: seasons > 1 ? [`1–${seasons}`] : [],
    rating: t.rating ? t.rating.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : undefined,
  };
}
export const seasonName = (n: number) => (n === 0 ? "Extras" : `Staffel ${n}`);
/** Extras stehen hinten. */
const inOrder = (d: Details) => [...(d.seasons ?? [])].sort((a, b) => (a.season || Infinity) - (b.season || Infinity));
/** Der Trailer läuft im Kasten und groß gleich an Ort und Stelle; klappt das nicht, öffnet `run` ihn im Player. */
export const trailerOf = (url: string | null | undefined, thumb: string | undefined, running: boolean, run: () => Promise<unknown>): Pick<About, "screen" | "trailer" | "media"> =>
  url ? { trailer: url, media: [{ kind: "film", url, thumb: thumb ?? "" }], screen: running ? { label: "Trailer fortsetzen", run } : { label: "Trailer", run, look: 0 } } : {};
/** Abspielen, von vorn, Trailer und andere Fassungen; für einen Film oder eine Folge. */
function buttonsFor(t: Title, d: Details, files: File[], stand: Stand | undefined, name: string, short = ""): Pick<About, "screen" | "buttons" | "more" | "trailer" | "media"> {
  const file = fileOf(files, stand);
  const from = resumeAt(file, stand);
  const run = (f: File, start: number) => () => playFilm(t, f, name, start);
  const buttons: Knopf[] = [];
  const more: Knopf[] = [];
  if (file) {
    buttons.push({ label: `${isFilmRunning(file.id) ? "Fortsetzen" : from ? "Weiterschauen" : "Abspielen"}  ${short}`.trim(), starts: true, run: run(file, from) });
    if (from) buttons.push({ label: "Von vorn", icon: FaUndo, starts: true, run: run(file, 0) });
  }
  for (const f of file ? files : []) if (f !== file) more.push({ label: fileLabel(f) || "Andere Fassung", starts: true, run: run(f, 0) });
  return { ...trailerOf(d.trailer, backdrops(t)[0], isTrailerRunning(t), () => playTrailer(t, d.trailer!)), buttons, more };
}
/** Ein Film hat nur eine Hülle, sie klappt gleich auf. */
const filmInside = (t: Title, d: Details, open: () => void): Inside => ({
  backdrop: sized(t.backdrop, "w1280"),
  music: d.theme ? () => themeOf(t.id) : undefined,
  list: [
    {
      item: { ...filmShelf(t), name: t.title },
      title: t.title,
      label: [t.year, t.runtime && minutes(t.runtime)].filter(Boolean).join("  ·  "),
      lines: () => [],
      text: () => d.overview ?? "",
      facts: () => {
        const file = fileOf(d.files ?? [], standsOf(t.id)[0]);
        return [...(t.genres.length ? [["Genre", t.genres.slice(0, 3).join(", ")] as [string, string]] : []), ...(file ? fileFacts(file) : [])];
      },
      first: () => 0,
      about: () => {
        const stand = standsOf(t.id)[0];
        const files = d.files ?? [];
        return {
          ...buttonsFor(t, d, files, stand, t.title),
          title: t.title,
          episode: "",
          seen: stand?.watched,
          toggleSeen: files.length ? () => void markSeen(files[0].id, !stand?.watched) : undefined,
          status: [filmStatus(t), stand?.watched ? "Gesehen" : stand?.position && `bei ${clock(stand.position)}`].filter(Boolean).join("  ·  "),
          text: d.overview ?? "",
          pictures: backdrops(t),
          ratings: ratingsOf(d.ratings),
        };
      },
      open,
    },
  ],
});
const seasonsInside = (t: Title, d: Details, open: (season: number) => void): Inside => ({
  backdrop: sized(t.backdrop, "w1280"),
  music: d.theme ? () => themeOf(t.id) : undefined,
  // Dort, wo man zuletzt war.
  at: Math.max(
    0,
    inOrder(d).findIndex((s) => s.season === standsOf(t.id)[0]?.season),
  ),
  list: inOrder(d).map(({ season, episodes, poster }) => ({
    item: { ...boxCovers({ poster: poster ?? t.poster }), name: t.title, label: seasonName(season), genre: t.genres[0], case: seasonCase(t.title, t.year, shortSharp(t.quality)) },
    title: t.title,
    label: seasonName(season),
    lines: () =>
      episodes.map((e) => {
        const s = standOfEpisode(t.id, e);
        return { n: String(e.episode), text: e.title ?? `Folge ${e.episode}`, seen: s?.watched, part: s?.position && s.duration ? s.position / s.duration : undefined };
      }),
    // Die angefangene Folge, sonst die erste, die noch fehlt.
    first: () => {
      const stands = episodes.map((e) => standOfEpisode(t.id, e));
      const on = stands.findIndex((s) => s?.position != null && !s.watched);
      return Math.max(0, on >= 0 ? on : stands.findIndex((s) => !s?.watched));
    },
    about: (i) => {
      const e = episodes[i];
      const stand = standOfEpisode(t.id, e);
      const file = fileOf(e.files, stand);
      const actions = buttonsFor(t, d, e.files, stand, playName(t.title, e), e.season ? `S${e.season} F${e.episode}` : "");
      return {
        ...actions,
        title: t.title,
        episode: `${e.episode}. ${e.title ?? `Folge ${e.episode}`}`,
        seen: stand?.watched,
        toggleSeen: file && (() => void markSeen(e.files[0].id, !stand?.watched)),
        status: [
          seasonName(season),
          e.airDate && new Date(`${e.airDate}T12:00`).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" }),
          e.runtime && minutes(e.runtime),
          stand?.watched ? "Gesehen" : stand?.position && `bei ${clock(stand.position)}`,
        ]
          .filter(Boolean)
          .join("  ·  "),
        text: e.overview || d.overview || "",
        pictures: [...stills(e), ...backdrops(t)],
        ratings: ratingsOf(d.ratings),
      };
    },
    open: () => open(season),
  })),
});

/** `mixed`: steht neben Spielen und muss zeigen, was es ist. */
function filmApp(t: Title, front: boolean, sub: FilmSub, mixed = false): App {
  const stand = standsOf(t.id)[0];
  const series = t.kind === "series";
  const show = (season?: number) => {
    filmPlace.id = t.id;
    filmPlace.season = season;
    Navigation.Navigate(FILM_ROUTE);
  };
  const own: Own = {
    covers: [...sized(t.poster, "w342"), ...(t.poster ? [t.poster] : [])],
    heroes: backdrops(t),
    logos: [],
    status: filmStatus(t),
    action: "Ansehen",
    badge: series && sub === "all" ? "Serie" : mixed ? "Film" : undefined,
    front,
    direct: true,
    progress: !series && stand?.position != null && stand.duration ? stand.position / stand.duration : undefined,
    seen: !series && stand?.watched,
    info: async () => {
      const d = await filmDetails(t.id);
      return { ...EMPTY, text: d.overview ?? "", tags: t.genres, critics: ratingsOf(d.ratings) };
    },
    shelf: () => filmShelf(t),
    inside: async () => (series ? seasonsInside : filmInside)(t, await filmDetails(t.id), show),
    open: () => show(),
    play: () => show(),
  };
  return pseudo(`film:${t.id}`, t.title, own);
}

const byTitle = (a: Title, b: Title) => a.title.localeCompare(b.title, "de", { sensitivity: "base", numeric: true });
/** Vorn, was man gerade schaut und was neu ist, dann das Alphabet; oder alles nach Namen. */
export function filmApps(sub: FilmSub, sort: Sort): App[] {
  const wanted = titles.filter((t) => sub === "all" || t.kind === sub).sort(byTitle);
  if (sort === "name") return wanted.map((t) => filmApp(t, false, sub));
  const now = wanted
    .filter(watching)
    .sort((a, b) => standsOf(b.id)[0].at.localeCompare(standsOf(a.id)[0].at))
    .slice(0, WATCHING_MAX);
  const fresh = wanted
    .filter((t) => !now.includes(t))
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
    .slice(0, NEW_MAX);
  const front = new Set([...now, ...fresh]);
  return [...[...front].map((t) => filmApp(t, true, sub)), ...wanted.filter((t) => !front.has(t)).map((t) => filmApp(t, false, sub))];
}
/** Womit man gerade beschäftigt ist, mit dem Zeitpunkt in Sekunden. */
export const watchingFilms = (): { app: App; kind: string; at: number }[] => titles.filter(watching).map((t) => ({ app: filmApp(t, false, "all"), kind: t.kind, at: Date.parse(standsOf(t.id)[0].at) / 1000 }));
export const searchableFilms = (): App[] => titles.map((t) => filmApp(t, false, "all", true));

export const isFilmRunning = (file: number) => isJobRunning(`film:${file}`);
export async function playFilm(t: Title, file: File, name: string, start = 0) {
  filmPlace.id = t.id;
  await startJob("film", `film:${file.id}`, name, () => api.launch(t.id, file.id, name, start));
}

export const isTrailerRunning = (t: Title) => isJobRunning(`trailer:${t.id}`);
export async function playTrailer(t: Title, url: string) {
  filmPlace.id = t.id;
  await startJob("film", `trailer:${t.id}`, `${t.title}  ·  Trailer`, () => api.trailer(t.id, `${t.title}  ·  Trailer`, url));
}

const START_DELAY_MS = 6000;
/** So lange braucht der Player nach dem Ende, um die Stelle zu speichern. */
const SAVED_MS = 1000;
let timer = 0;
let watch: { unregister?: () => void } | undefined;
export function startFilme() {
  timer = window.setTimeout(() => void loadFilms(), START_DELAY_MS);
  watch = SteamClient.GameSessions.RegisterForAppLifetimeNotifications((n: { bRunning: boolean }) => {
    if (!n.bRunning && started.page === "film") window.setTimeout(() => void loadFilms(false), SAVED_MS);
  });
}
export function stopFilme() {
  window.clearTimeout(timer);
  watch?.unregister?.();
}
