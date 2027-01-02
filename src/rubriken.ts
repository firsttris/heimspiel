// Die Mediathek nach Themen: Reihen, Serien und Videos von ARD, ZDF, ARTE, Pluto TV und Red Bull TV. Was py/rubriken.py liefert, steht hier bereit.
import { callable, toaster } from "@decky/api";
import { Navigation } from "@decky/ui";
import { useEffect, useState } from "react";

import { minutes } from "./filme";
import { pseudo } from "./konsolen";
import { type MediathekItem, type MediathekStand, REIHE_ROUTE, mediathekBase, mediathekPlace, picture } from "./mediathek";
import { type Job, startJob, started } from "./start";
import type { App } from "./steam";

declare const SteamClient: any;

/** Ein Film, eine Folge, ein Beitrag oder eine ganze Sendung. */
export interface Title {
  id: string;
  /** Woher es kommt, etwa `ard:…` oder `zdf-serie:…`. */
  ref: string;
  kind: "film" | "series";
  title: string;
  /** Zusatz des Senders, etwa „Tragikomödie“. */
  line: string;
  text: string;
  sender: string;
  poster: string;
  tile: string;
  picture: string;
  duration: number;
  /** Bis wann und seit wann es zu sehen ist, in Sekunden; 0 heißt unbekannt. */
  until: number;
  date: number;
  fsk: number;
  season: number;
  episode: number;
  show: string;
  showTitle: string;
  seasons?: number;
  /** Eine Lieblingsreihe aus der Ansicht „Von A bis Z“. */
  old?: MediathekItem;
}

export interface TitleRow {
  id: string;
  title: string;
  titles: Title[];
}

export interface Series {
  title: Title;
  /** Mit Staffeln, die man von vorn schaut; sonst steht die neueste Ausgabe vorn. */
  story: boolean;
  episodes: Title[];
}

interface Page {
  rows: TitleRow[];
  error?: string;
  waiting: boolean;
}
interface Answer<T> {
  result?: T;
  error?: string;
}
interface Progress {
  stands: MediathekStand[];
}

const api = {
  page: callable<[area: string, cached: boolean], Answer<{ rows: TitleRow[]; marked: Title[]; error?: string } & Progress>>("rubrik_page"),
  series: callable<[ref: string], Answer<Series & Progress>>("rubrik_series"),
  about: callable<[ref: string], Answer<{ text: string; blocked: string }>>("rubrik_about"),
  search: callable<[text: string], Answer<{ rows: TitleRow[] } & Partial<Progress>>>("rubrik_search"),
  mark: callable<[title: Title, on: boolean], Answer<Title[]>>("rubrik_mark"),
  seen: callable<[id: string, seen: boolean], Answer<MediathekStand[]>>("mediathek_mark"),
  launch: callable<[title: Title, again?: boolean], Job>("rubrik_launch"),
};

export const SENDUNG_ROUTE = "/heimspiel/sendung";
export const MEDIA_SUBS = [
  { id: "m-start", label: "Start" },
  { id: "m-filme", label: "Filme" },
  { id: "m-serien", label: "Serien" },
  { id: "m-dokus", label: "Dokus" },
  { id: "m-sport", label: "Sport" },
  { id: "m-kinder", label: "Kinder" },
  { id: "m-shows", label: "Shows" },
  { id: "m-nachrichten", label: "Nachrichten" },
] as const;
export type MediaSub = (typeof MEDIA_SUBS)[number]["id"];

const pages = new Map<string, Page>();
const seriesKnown = new Map<string, Series>();
const abouts = new Map<string, { text: string; blocked: string }>();
let stands = new Map<string, MediathekStand>();
let marked: Title[] = [];
let version = 0;
/** Welche Sendung offen ist, und wohin es nach einem Video zurückgeht. */
export const rubrikPlace: { series?: Title; from?: "home" | "series" | "search" } = {};

const listeners = new Set<() => void>();
const changed = () => {
  version += 1;
  listeners.forEach((l) => l());
};
export function useRubriken() {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return version;
}

const EMPTY: Page = { rows: [], waiting: true };
export const pageOf = (sub: string) => pages.get(sub) ?? EMPTY;
export const standOf = (t: Title) => stands.get(t.id);
export const isMarked = (ref: string) => marked.some((m) => m.ref === ref);
const keep = (next?: MediathekStand[]) => next && (stands = new Map(next.map((s) => [s.id, s])));

/** Erst das Gemerkte, dann frisch. */
export async function loadPage(sub: string) {
  const area = sub.replace("m-", "");
  await mediathekBase();
  for (const cached of pages.get(sub)?.rows.length ? [false] : [true, false]) {
    try {
      const { result, error } = await api.page(area, cached);
      const old = pageOf(sub).rows;
      // Die neuen Folgen kommen erst beim zweiten Lesen; die übrigen Reihen sollen dabei stehen bleiben.
      const rows = result && JSON.stringify(result.rows) !== JSON.stringify(old) ? result.rows : old;
      pages.set(sub, { rows, error: result?.error ?? error, waiting: cached && !rows.length });
      if (result) {
        keep(result.stands);
        marked = result.marked;
      }
    } catch (e) {
      console.error("[heimspiel] Mediathek", e);
      pages.set(sub, { ...pageOf(sub), waiting: false });
    }
    changed();
  }
}

export const seriesOf = (ref: string) => seriesKnown.get(ref);
export async function loadSeries(ref: string) {
  const { result, error } = await api.series(ref);
  if (!result) throw new Error(error);
  keep(result.stands);
  seriesKnown.set(ref, result);
  changed();
}

/** Beschreibung und Sperren stehen nur auf der Seite des Titels. */
export const aboutOf = (t: Title) => abouts.get(t.ref);
export async function loadAbout(t: Title) {
  if (abouts.has(t.ref) || /^(alt|pluto|redbull|servus)/.test(t.ref)) return;
  const { result } = await api.about(t.ref);
  if (!result) return;
  abouts.set(t.ref, result);
  changed();
}

/** Bei einer Folge merkt man sich die ganze Sendung, bei einem Film den Film. */
export function markable(t: Title, sub?: string): Title | undefined {
  if (t.ref.startsWith("alt")) return undefined;
  if (t.kind === "series" || !t.show || (sub === "m-filme" && !t.episode)) return t;
  return { ...t, ref: t.show, kind: "series", title: t.showTitle, line: "", text: "", until: 0, duration: 0, season: 0, episode: 0, show: "", showTitle: "" };
}
export async function toggleMark(t: Title) {
  const on = !isMarked(t.ref);
  const { result, error } = await api.mark(t, on);
  if (!result) return void toaster.toast({ title: "Nicht gemerkt", body: error });
  marked = result;
  changed();
  toaster.toast({ title: on ? "Gemerkt" : "Nicht mehr gemerkt", body: t.title });
  void loadPage("m-start");
}
export async function setSeen(t: Title, seen: boolean) {
  const { result, error } = await api.seen(t.id, seen);
  if (!result) return void toaster.toast({ title: "Nicht gemerkt", body: error });
  keep(result);
  changed();
  void loadPage("m-start");
}

export async function searchTitles(text: string): Promise<TitleRow[]> {
  await mediathekBase();
  const { result, error } = await api.search(text);
  if (!result) throw new Error(error);
  keep(result.stands);
  return result.rows;
}

/** Filme und Folgen laufen sofort, eine Sendung öffnet ihre Folgen. */
export function openTitle(t: Title, from: "home" | "series" | "search") {
  if (t.old) {
    mediathekPlace.show = t.old;
    return Navigation.Navigate(REIHE_ROUTE);
  }
  if (t.kind === "series") {
    rubrikPlace.series = t;
    return Navigation.Navigate(SENDUNG_ROUTE);
  }
  rubrikPlace.from = from;
  mediathekPlace.id = undefined;
  void startJob("mediathek", `mediathek:${t.id}`, nameOf(t), () => api.launch(t));
}

// ---------- Worte ----------

const DAY_S = 24 * 3600;
const HOT_DAYS = 14;
/** „noch 2 Tage“, wenn es bald verschwindet. */
export function leaving(t: Title, now = Date.now() / 1000): string {
  const left = t.until - now;
  // Nachrichten stehen immer nur ein paar Tage da; das muss man nicht ansagen.
  if (!t.until || left < 0 || left > HOT_DAYS * DAY_S || isNew(t)) return "";
  // Gezählt wird in Kalendertagen: Was morgen früh verschwindet, ist heute Abend zum letzten Mal da.
  const day = (s: number) => new Date(s * 1000).setHours(0, 0, 0, 0);
  const days = Math.round((day(t.until) - day(now)) / 1000 / DAY_S);
  return days <= 0 ? "nur noch heute" : days === 1 ? "bis morgen" : `noch ${days} Tage`;
}
/** Ab 16 zeigen die Sender erst ab 22 Uhr, ab 18 erst ab 23 Uhr. */
export function curfew(t: Title, hour = new Date().getHours()): string {
  // Nur die öffentlich-rechtlichen haben diese Sendezeiten; Pluto TV führt tagsüber gar nichts ab 16.
  if (/^(pluto|redbull|servus)/.test(t.ref)) return "";
  const from = t.fsk >= 18 ? 23 : t.fsk >= 16 ? 22 : 0;
  return from && hour >= 6 && hour < from ? `erst ab ${from} Uhr` : "";
}
export const isNew = (t: Title) => !!t.date && Date.now() / 1000 - t.date < 3 * DAY_S && t.date < Date.now() / 1000;
export const nameOf = (t: Title) => (t.episode && t.showTitle && !t.title.includes(t.showTitle) ? `${t.showTitle}: ${t.title}` : t.title);
export const numberOf = (t: Title) => (t.season && t.season < 1900 && t.episode ? `Staffel ${t.season}  ·  Folge ${t.episode}` : t.episode ? `Folge ${t.episode}` : "");
export const lengthOf = (t: Title) => (t.duration ? minutes(Math.max(1, Math.round(t.duration / 60))) : "");
export const dayOf = (t: Title) => (t.date ? new Date(t.date * 1000).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" }) : "");
/** Was noch fehlt, „gesehen“ oder die Länge. */
export function restOf(t: Title): string {
  const s = standOf(t);
  return s?.seen ? "gesehen" : s ? `noch ${minutes(Math.max(1, Math.round((s.duration - s.position) / 60)))}` : lengthOf(t);
}

// ---------- Von A bis Z ----------

export type Senders = "" | "ard" | "zdf" | "arte" | "pluto" | "redbull" | "servus" | "srf";
const SENDERS: { id: Senders; label: string }[] = [
  { id: "", label: "Alle Sender" },
  { id: "ard", label: "Nur ARD" },
  { id: "zdf", label: "Nur ZDF" },
  { id: "arte", label: "Nur ARTE" },
  { id: "pluto", label: "Nur Pluto TV" },
  { id: "redbull", label: "Nur Red Bull TV" },
  { id: "servus", label: "Nur ServusTV" },
  { id: "srf", label: "Nur SRF" },
];
/** Das SRF kommt aus dem Verzeichnis und trägt dessen Kennung. */
const isFrom = (t: Title, id: Senders) => (id === "srf" ? t.sender === "SRF" : t.ref.startsWith(id));
/** Nur Sender, von denen in diesem Bereich auch etwas da ist. */
export const sendersOf = (sub: string) => SENDERS.filter((s) => !s.id || pageOf(sub).rows.some((r) => r.titles.some((t) => isFrom(t, s.id))));
/** Pluto TV unterbricht mit Werbung; das soll man vorher wissen. */
export const withAds = (t: Title) => t.ref.startsWith("pluto");
/** Auf diesen Postern steht der Name schon. */
export const namedPoster = (t: Title) => !!t.poster && /^(ard|arte|pluto)/.test(t.ref);

/** Filme und Serien haben Poster, alles andere Standbilder. */
export const tallTiles = (sub: string) => sub === "m-filme" || sub === "m-serien";
export const kindWord = (sub: string) => (sub === "m-serien" || sub === "m-start" ? "Serie" : "Sendung");

/** Alle Titel eines Bereichs als Kacheln. */
export function titleApps(sub: string, sender: Senders): App[] {
  const all = new Map<string, Title>();
  const tall = tallTiles(sub);
  const only = sendersOf(sub).some((s) => s.id === sender) ? sender : "";
  for (const r of pageOf(sub).rows) for (const t of r.titles) if (isFrom(t, only)) all.set(t.id, t);
  return [...all.values()]
    .map((t) => {
      const s = standOf(t);
      const open = () => openTitle(t, "home");
      return pseudo(`rubrik:${t.id}`, nameOf(t), {
        covers: (tall ? [t.poster, t.tile] : [t.tile, t.poster]).map(picture).filter(Boolean),
        heroes: [picture(t.picture || t.tile)].filter(Boolean),
        logos: [],
        status: [t.line || (t.kind === "series" ? kindWord(sub) : ""), lengthOf(t), t.sender, withAds(t) ? "mit Werbung" : "", leaving(t), curfew(t)].filter(Boolean).join("  ·  "),
        action: t.kind === "series" ? "Ansehen" : "Abspielen",
        badge: leaving(t) || undefined,
        caption: tall && namedPoster(t) ? undefined : nameOf(t),
        text: t.text || undefined,
        progress: s && !s.seen ? s.position / s.duration : undefined,
        seen: s?.seen,
        direct: true,
        open,
        play: open,
      });
    })
    .sort((a, b) => a.display_name.localeCompare(b.display_name, "de", { sensitivity: "base", numeric: true }));
}

const SAVED_MS = 1000;
let watch: { unregister?: () => void } | undefined;
export function startRubriken() {
  // Nach einem Video steht woanders, wie weit es war.
  watch = SteamClient.GameSessions.RegisterForAppLifetimeNotifications((n: { bRunning: boolean }) => {
    if (n.bRunning || started.page !== "mediathek" || !rubrikPlace.from) return;
    window.setTimeout(() => {
      void loadPage("m-start");
      if (rubrikPlace.from === "series" && rubrikPlace.series) loadSeries(rubrikPlace.series.ref).catch(() => undefined);
    }, SAVED_MS);
  });
}
export function stopRubriken() {
  watch?.unregister?.();
}
