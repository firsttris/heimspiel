// Bewertung und Jahr für die Rücken der Spiele, die nicht aus Steam kommen. Steam nennt sie nur für die eigene
// Bibliothek; die übrigen werden nach und nach im Shop nachgeschlagen und gemerkt.
import { fetchNoCors } from "@decky/api";
import { Router } from "@decky/ui";

import { findOnSteam } from "./info";
import { printFromConsole } from "./konsolen";
import type { Entry } from "./laufzeit";

/** `id`: Nummer bei Steam, 0: gibt es dort nicht. `at`: wann nachgesehen, in Tagen. */
interface Print {
  id: number;
  rating?: number;
  year?: string;
  at: number;
}

const KEY = "heimspiel-noten";
const ITEMS = "https://api.steampowered.com/IStoreBrowseService/GetItems/v1/";
const DAY_MS = 86_400_000;
const KEEP_DAYS = 60;
/** So viele Spiele beantwortet der Shop auf einmal. */
const BATCH = 50;
/** Die Suche nach Namen verträgt nur wenige Anfragen je Minute. */
const PAUSE_MS = 2000;
const RETRY_MS = 15 * 60_000;

let saved: Record<string, Print> = {};
try {
  saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
} catch {
  // Unlesbar: dann wird neu nachgesehen.
}
let busy = false;
let notBefore = 0;

export const printOf = (key: string): Pick<Print, "rating" | "year"> | undefined => saved[key];
/** Spiele aus Steam, zu denen Steam selbst nichts sagt. */
const wished = new Map<number, Pick<Entry, "key" | "name" | "steamId">>();
export function printOfSteam(appid: number, name: string) {
  const key = `steam:${appid}`;
  if (!saved[key]) wished.set(appid, { key, name, steamId: appid });
  return printOf(key);
}

const today = () => Math.floor(Date.now() / DAY_MS);
const save = () => localStorage.setItem(KEY, JSON.stringify(saved));
const pause = () => new Promise((r) => setTimeout(r, PAUSE_MS));

async function ask(ids: number[]): Promise<Map<number, Pick<Print, "rating" | "year">>> {
  const input = { ids: ids.map((appid) => ({ appid })), context: { language: "german", country_code: "DE" }, data_request: { include_reviews: true, include_release: true } };
  const res = await fetchNoCors(`${ITEMS}?input_json=${encodeURIComponent(JSON.stringify(input))}`);
  if (!res.ok) throw new Error(`Steam-Bewertungen: ${res.status}`);
  const found = new Map<number, Pick<Print, "rating" | "year">>();
  for (const x of (await res.json()).response?.store_items ?? []) {
    const released = x.release?.original_release_date || x.release?.original_steam_release_date || x.release?.steam_release_date;
    found.set(x.appid, { rating: x.reviews?.summary_filtered?.percent_positive || undefined, year: released ? String(new Date(released * 1000).getFullYear()) : undefined });
  }
  return found;
}

/** Sieht nach, was noch fehlt oder alt ist. Zeigt sich, sobald ein Regal das nächste Mal aufgebaut wird. */
export async function learnPrints(entries: Entry[], stopped: () => boolean) {
  if (busy || Date.now() < notBefore) return;
  const due = [...entries, ...wished.values()].filter((e) => !(saved[e.key]?.at > today() - KEEP_DAYS));
  if (!due.length) return;
  busy = true;
  try {
    const ready: { key: string; id: number }[] = [];
    const flush = async () => {
      const now = ready.splice(0, BATCH);
      if (!now.length) return;
      const found = await ask([...new Set(now.map((x) => x.id))]);
      for (const { key, id } of now) saved[key] = { id, ...found.get(id), at: today() };
      save();
    };
    // Erst alle mit bekannter Nummer, das geht in wenigen Anfragen.
    for (const e of due) {
      const id = e.steamId || saved[e.key]?.id;
      if (id) ready.push({ key: e.key, id });
    }
    while (ready.length) await flush();
    for (const e of due) {
      if (e.steamId || saved[e.key]?.at === today()) continue;
      if (stopped() || Router.MainRunningApp) return;
      let id = 0;
      if (e.steamId !== null) {
        id = (await findOnSteam(e.name))?.id ?? 0;
        await pause();
      }
      if (id) {
        ready.push({ key: e.key, id });
        if (ready.length >= 10) await flush();
      } else {
        saved[e.key] = { id, ...(await printFromConsole(e.name)), at: today() };
        save();
      }
    }
    await flush();
  } catch (e) {
    notBefore = Date.now() + RETRY_MS;
    console.warn("[heimspiel] Bewertungen", e);
  } finally {
    busy = false;
  }
}
