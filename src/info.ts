// Alles über ein Spiel für die Detailseite: aus dem Steam-Shop, von ProtonDB und notfalls aus dem eigenen Store.
import { fetchNoCors } from "@decky/api";

import { infoFromConsole } from "./konsolen";
import { Entry, StoreInfo, storeInfo } from "./laufzeit";

export interface Block {
  kind: "heading" | "text";
  text: string;
}
/** `back`: die echte Rückseite der Verpackung, `still`: ein Bild aus dem Spiel. */
export interface Shot {
  small: string;
  full: string;
  back?: boolean;
  still?: boolean;
}
export interface Trailer {
  name: string;
  thumb: string;
  manifest: string;
  direct?: boolean;
}
export interface Requirement {
  name?: string;
  value: string;
}
export interface Info {
  steamId?: number;
  text: string;
  about: Block[];
  tags: string[];
  developer: string;
  publisher: string;
  release: string;
  languages: string;
  shots: Shot[];
  trailers: Trailer[];
  /** Die Bilder sind nicht breit: Konsolen für Röhrenfernseher und die meisten Handhelds. */
  square?: boolean;
  hero?: string;
  metacritic?: number;
  reviews?: { grade: string; verdict: string; count: string };
  proton?: string;
  /** Bewertung aus einer anderen Quelle. */
  score?: { value: string; label: string; percent: number };
  /** Was Zuschauer und Kritiker zu einem Film oder einer Serie sagen. */
  critics?: { source: string; value: string; of: string; percent: number }[];
  emulator?: string;
  features: string[];
  notes: string[];
  devices: Device[];
  minimum: Requirement[];
  recommended: Requirement[];
}
/** Wie ein Spiel auf einem Gerät läuft, nach Valves eigenem Test. */
export interface Device {
  name: string;
  grade: "positive" | "mixed" | "negative" | "none";
  verdict: string;
  reasons: string[];
}
/** Welches Spiel: mit Steam-Nummer, oder nach Namen gesucht. */
export interface Wanted {
  steamId?: number;
  name: string;
  entry?: Entry;
}

const STORE = "https://store.steampowered.com";
const MAX_SHOTS = 12;
const MAX_TRAILERS = 4;
const MAX_TAGS = 6;
const TIERS: Record<string, string> = { platinum: "Platin", gold: "Gold", silver: "Silber", bronze: "Bronze", borked: "Läuft nicht" };
/** Steams Nummern für Eigenschaften, in unseren Worten. */
const FEATURES: [string, number[]][] = [
  ["Volle Controllerunterstützung", [28]],
  ["Teilweise Controllerunterstützung", [18]],
  ["Einzelspieler", [2]],
  ["Mehrspieler", [1, 20, 36]],
  ["Koop", [9, 38]],
  ["Gemeinsam an einem Bildschirm", [24, 37, 39]],
  ["HDR", [61]],
];

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

/** HTML aus dem Shop als reiner Text, mit Überschriften und Absätzen. */
function blocks(html: string): Block[] {
  const doc = parse(html);
  doc.querySelectorAll("style,script").forEach((e) => e.remove());
  doc.querySelectorAll("br").forEach((e) => e.replaceWith("\n"));
  doc.querySelectorAll("li").forEach((e) => e.prepend("•  "));
  doc.querySelectorAll("p,div,li,ul,h1,h2,h3,h4").forEach((e) => (e.before("\n"), e.after("\n")));
  doc.querySelectorAll("h1,h2,h3,h4").forEach((e) => (e.textContent = `\u0001${(e.textContent ?? "").replace(/\s+/g, " ").trim()}`));
  return (doc.body.textContent ?? "")
    .split("\n")
    .map((l) =>
      l
        .replace(/\uFEFF/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((l) => l && l !== "\u0001" && l !== "•")
    .map((l) => (l[0] === "\u0001" ? { kind: "heading", text: l.slice(1).trim() } : { kind: "text", text: l }));
}
const plain = (html: string) =>
  blocks(html)
    .map((b) => b.text)
    .join(" ");

function requirements(html: unknown): Requirement[] {
  if (typeof html !== "string") return [];
  return blocks(html)
    .map((b) => b.text.replace(/^•\s*/, ""))
    .filter((l, i) => i > 0 || !l.endsWith(":"))
    .map((l) => {
      const at = l.indexOf(": ");
      return at > 0 && at <= 30 ? { name: l.slice(0, at).replace(/[\s*]+$/, ""), value: l.slice(at + 2).trim() } : { value: l };
    });
}

const plainName = (s: string) =>
  s
    .replace(/&/g, " and ")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
const EDITION = /(gameoftheyearedition|gotyedition|goty|definitiveedition|enhancededition|completeedition|deluxeedition|standardedition|ultimateedition|directorscut|remastered)$/;
const bare = (plainly: string) => plainly.replace(EDITION, "") || plainly;

/** Sucht das Spiel im Steam-Shop: gleicher Name, sonst gleicher Name bis auf die Ausgabe. */
export async function findOnSteam(name: string): Promise<{ id: number; sure: boolean } | undefined> {
  const wanted = plainName(name);
  if (!wanted) return undefined;
  const words = name.split(/[^\p{L}\p{N}']+/u).filter(Boolean);
  const count = words.findIndex((_, i) => plainName(words.slice(0, i + 1).join("")) === bare(wanted));
  const terms = [...new Set([name, words.slice(0, count < 0 ? undefined : count + 1).join(" ")])];
  for (const term of terms) {
    const res = await fetchNoCors(`${STORE}/api/storesearch/?term=${encodeURIComponent(term)}&l=english&cc=US`);
    if (!res.ok) throw new Error(`Steam-Suche: ${res.status}`);
    const items = ((await res.json()).items ?? []).filter((x: any) => x.type === "app").map((x: any) => ({ id: x.id as number, name: plainName(x.name) }));
    const hit = items.find((x: any) => x.name === wanted) ?? items.find((x: any) => bare(x.name) === bare(wanted));
    if (hit) return { id: hit.id, sure: hit.name === wanted || bare(hit.name) === hit.name };
  }
  return undefined;
}

async function protonTier(id: number): Promise<string | undefined> {
  const res = await fetchNoCors(`https://www.protondb.com/api/v1/reports/summaries/${id}.json`);
  return res.ok ? TIERS[(await res.json()).tier] : undefined;
}

declare const LocalizationManager: any;
/** Valves Kennzahlen für die Art eines Testergebnisses: 2 geht nicht, 3 mit Einschränkung. */
const PROBLEMS = [2, 3];

function device(name: string, category: number | null, items: { display_type: number; loc_token: string }[] | null): Device {
  const all = items ?? [];
  const slow = all.some((x) => /NotPerformant|GraphicsPerformance/.test(x.loc_token));
  const reasons = all
    .filter((x) => PROBLEMS.includes(x.display_type))
    .map((x) => LocalizationManager.LocalizeString(x.loc_token) as string | undefined)
    .filter((x): x is string => !!x);
  if (category === 3) return { name, grade: "positive", verdict: "Läuft gut", reasons };
  if (category === 2) return { name, grade: "mixed", verdict: slow ? "Läuft mittelmäßig" : "Läuft, mit Einschränkungen", reasons };
  if (category === 1) return { name, grade: "negative", verdict: slow ? "Läuft schlecht" : "Läuft nicht", reasons };
  return { name, grade: "none", verdict: "Noch nicht getestet", reasons: [] };
}

async function devices(id: number): Promise<Device[]> {
  const res = await fetchNoCors(`${STORE}/saleaction/ajaxgetdeckappcompatibilityreport?nAppID=${id}&l=german`);
  const r = res.ok ? (await res.json()).results : undefined;
  // Ohne Test kommt eine leere Liste statt eines Eintrags.
  if (!r?.appid) return [];
  return [device("Steam Machine", r.machine_resolved_category, r.machine_resolved_items), device("Steam Deck", r.resolved_category, r.resolved_items)];
}

/** Bewertung und Schlagworte stehen nur in dem kleinen Fenster, das der Shop über einem Spiel zeigt. */
async function opinion(id: number): Promise<Pick<Info, "reviews" | "tags">> {
  const doc = parse(await (await fetch(`${STORE}/apphoverpublic/${id}?l=german`)).text());
  const summary = doc.querySelector(".hover_review_summary .game_review_summary");
  const grade = ["positive", "mixed", "negative"].find((g) => summary?.classList.contains(g));
  const count = /\((\d[^)]*)\)/.exec(doc.querySelector(".hover_review_summary")?.textContent ?? "")?.[1] ?? "";
  return {
    reviews: grade && summary ? { grade, verdict: summary.textContent!.trim(), count } : undefined,
    tags: [...doc.querySelectorAll(".app_tag")].map((e) => e.textContent!.trim()).slice(0, MAX_TAGS),
  };
}

async function fromSteam(id: number): Promise<Info | undefined> {
  const optional = <T>(p: Promise<T>) => p.catch((e) => (console.warn("[heimspiel]", e), undefined));
  const [res, view, proton, tested] = await Promise.all([fetch(`${STORE}/api/appdetails?appids=${id}&l=german`), optional(opinion(id)), optional(protonTier(id)), optional(devices(id))]);
  if (!res.ok) throw new Error(`Steam-Shop: ${res.status}`);
  const d = (await res.json())?.[id]?.data;
  if (!d) return undefined;
  const categories: number[] = (d.categories ?? []).map((c: any) => c.id);
  return {
    steamId: id,
    text: plain(d.short_description ?? ""),
    about: blocks(d.about_the_game ?? ""),
    tags: view?.tags.length ? view.tags : (d.genres ?? []).map((g: any) => g.description),
    developer: (d.developers ?? []).join(", "),
    publisher: (d.publishers ?? []).join(", "),
    release: d.release_date?.date ?? "",
    languages: plain(
      String(d.supported_languages ?? "")
        .split("<br>")[0]
        .replace(/<strong>\*<\/strong>/g, "*"),
    ),
    shots: (d.screenshots ?? []).slice(0, MAX_SHOTS).map((s: any) => ({ small: s.path_thumbnail, full: s.path_full })),
    trailers: (d.movies ?? [])
      .filter((m: any) => m.dash_av1)
      .slice(0, MAX_TRAILERS)
      .map((m: any) => ({ name: m.name, thumb: m.thumbnail, manifest: m.dash_av1 })),
    hero: d.screenshots?.[0]?.path_full,
    metacritic: d.metacritic?.score,
    reviews: view?.reviews,
    proton,
    features: FEATURES.filter(([, ids]) => ids.some((x) => categories.includes(x))).map(([name]) => name),
    notes: [d.ext_user_account_notice && `Braucht ein Konto: ${plain(d.ext_user_account_notice)}`, d.drm_notice && `Kopierschutz: ${plain(d.drm_notice)}`].filter(Boolean),
    devices: tested ?? [],
    minimum: requirements(d.pc_requirements?.minimum),
    recommended: requirements(d.pc_requirements?.recommended),
  };
}

function fromStore(s: StoreInfo, name: string): Info | undefined {
  const text = plainName(s.text) === plainName(name) ? "" : s.text;
  if (!text && !s.hero && !s.shots.length) return undefined;
  return {
    text,
    about: [],
    tags: s.tags,
    developer: "",
    publisher: "",
    release: "",
    languages: "",
    shots: s.shots,
    trailers: [],
    hero: s.hero ?? undefined,
    features: [],
    notes: [],
    devices: [],
    minimum: [],
    recommended: [],
  };
}

const cache = new Map<string, Info | undefined>();

export async function loadInfo(w: Wanted): Promise<Info | undefined> {
  const key = w.steamId ? String(w.steamId) : `${w.entry?.key ?? ""}|${w.name}`;
  if (cache.has(key)) return cache.get(key);
  let found: { id: number; sure: boolean } | undefined;
  if (w.steamId) found = { id: w.steamId, sure: true };
  else if (w.entry?.steamId) found = { id: w.entry.steamId, sure: true };
  // null heißt: in Laufzeit steht, dass es das Spiel bei Steam nicht gibt.
  else if (w.entry?.steamId !== null) found = await findOnSteam(w.name);
  const steam = found && (await fromSteam(found.id));
  const own = !(steam && found?.sure) && w.entry && w.entry.source !== "local" ? fromStore(await storeInfo(w.entry.key), w.name) : undefined;
  const info = steam && (found!.sure || !own?.text) ? steam : (own ?? steam ?? (await infoFromConsole(w.name)));
  cache.set(key, info);
  return info;
}
