// Verbindung zu Laufzeit: Spiele lesen, eingerichtete in Steam eintragen, Store-Spiele installieren.
import { callable, toaster } from "@decky/api";
import { Navigation, Router } from "@decky/ui";
import { useEffect, useState } from "react";

import { ownShortcuts } from "./eintraege";
import { learnPrints } from "./noten";
import { giveIcons } from "./symbole";

declare const SteamClient: any;
declare const appStore: any;

export type Source = "local" | "epic" | "gog" | "amazon";
export interface Entry {
  key: string;
  name: string;
  source: Source;
  /** Nur bei eingerichteten Spielen. */
  gameId: string | null;
  /** Steam-Nummer aus Laufzeit; null: gibt es bei Steam nicht. Fehlt, wenn Laufzeit nichts weiß. */
  steamId?: number | null;
  cover: string | null;
  wide: string | null;
  /** Liegt auf einem Server. */
  network?: boolean;
  /** Gespielte Sekunden und Zeitpunkt des letzten Spielens, wie Laufzeit sie zählt. */
  playtime?: number;
  lastPlayed?: number;
}
export interface Install {
  key: string;
  name: string;
  state: "running" | "done" | "failed" | "cancelled";
  percent: number;
  error: string | null;
}
export interface StoreInfo {
  text: string;
  tags: string[];
  hero: string | null;
  shots: { small: string; full: string }[];
  free: number;
}
type Picture = { data: string; type: string };

const api = {
  available: callable<[], boolean>("available"),
  launcher: callable<[], string>("launcher"),
  library: callable<[], Entry[]>("library"),
  libraryCached: callable<[], Entry[]>("library_cached"),
  artwork: callable<[key: string, gameId: string, cover: string | null, wide: string | null], Record<string, Picture>>("artwork"),
  startInstall: callable<[key: string, name: string], Install>("start_install"),
  installStatus: callable<[], Install | null>("install_status"),
  clearInstall: callable<[], void>("clear_install"),
  cancelInstall: callable<[], void>("cancel_install"),
  getCreated: callable<[], string[]>("get_created"),
  setCreated: callable<[ids: string[]], void>("set_created"),
};
export const storeInfo = callable<[key: string], StoreInfo>("store_info");

export const SOURCE_NAMES: Record<Source, string> = { local: "Laufzeit", epic: "Epic", gog: "GOG", amazon: "Amazon" };

/** Steams Nummern für die Bildarten eines Eintrags. */
const ART_TYPES: Record<string, number> = { cover: 0, hero: 1, logo: 2, wide: 3 };
const START_DELAY_MS = 6000;
const REFRESH_MS = 60000;
const POLL_MS = 1500;

let entries: Entry[] = [];
let install: Install | null = null;
/** Steam-Eintrag zu jeder Laufzeit-Spiel-ID. */
const appids = new Map<string, number>();
const known = new Set<number>();
const listeners = new Set<() => void>();
let timers: number[] = [];
let stopped = true;
let syncing = false;
/** Bis die Bibliothek nach dem Start zum ersten Mal gelesen ist. */
let waiting = true;

const changed = () => listeners.forEach((l) => l());
const fail = (what: string) => (e: unknown) => console.error(`[heimspiel] ${what}`, e);

/** Zeichnet neu, sobald sich an Laufzeits Spielen oder einer Installation etwas ändert. */
export function useLaufzeit() {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return { entries, install, waiting };
}
export const allEntries = () => entries;
export const appidOf = (e: Entry) => (e.gameId ? appids.get(e.gameId) : undefined);

export const entryOf = (appid: number) => entries.find((e) => appidOf(e) === appid);

function details(appid: number): Promise<any> {
  return new Promise((resolve) => {
    let sub: any;
    const done = (d: any) => {
      window.clearTimeout(timer);
      window.setTimeout(() => sub?.unregister?.(), 0);
      resolve(d);
    };
    const timer = window.setTimeout(() => done(null), 3000);
    sub = SteamClient.Apps.RegisterForAppDetails(appid, done);
  });
}

/** Findet vorhandene Einträge an ihrem Startbefehl wieder, auch solche, die Laufzeit selbst angelegt hat. Zurück kommen die Namen derer, zu denen Steam noch nichts sagt. */
async function scanShortcuts(): Promise<Set<string>> {
  const silent = new Set<string>();
  const all = ownShortcuts().map((a) => a.appid as number);
  for (const [id, appid] of appids) if (!all.includes(appid)) appids.delete(id);
  for (const appid of all) {
    if (known.has(appid)) continue;
    const d = await details(appid);
    if (!d) {
      silent.add(appStore.GetAppOverviewByAppID(appid)?.display_name);
      continue;
    }
    known.add(appid);
    const id = /--run\s+([0-9a-f-]{36})/.exec(d.strShortcutLaunchOptions ?? "")?.[1];
    if (id) appids.set(id, appid);
  }
  return silent;
}

async function addShortcut(e: Entry, exe: string, dir: string, onCreated: () => Promise<void>) {
  const id = e.gameId!;
  const options = `--run ${id}`;
  const appid: number = await SteamClient.Apps.AddShortcut(e.name, exe, dir, options);
  if (!appid) throw new Error(`Steam hat keinen Eintrag für ${e.name} angelegt`);
  SteamClient.Apps.SetShortcutName(appid, e.name);
  SteamClient.Apps.SetShortcutLaunchOptions(appid, options);
  known.add(appid);
  await onCreated();
  try {
    const art = await api.artwork(e.key, id, e.cover, e.wide);
    for (const [kind, pic] of Object.entries(art)) await SteamClient.Apps.SetCustomArtworkForApp(appid, pic.data, pic.type, ART_TYPES[kind]);
  } catch (err) {
    fail(`Bilder für ${e.name}`)(err);
  }
  // Erst jetzt gilt das Spiel als fertig, damit seine Seite gleich mit Bildern aufgeht.
  appids.set(id, appid);
}

/** Gleicht Steams Einträge mit den eingerichteten Spielen ab. Entfernt nur, was Heimspiel selbst angelegt hat. */
async function syncShortcuts() {
  const silent = await scanShortcuts();
  const ready = entries.filter((e) => e.gameId);
  const created = new Set(await api.getCreated());
  const laufzeit = ownShortcuts().find((a) => /^laufzeit$/i.test(a.display_name));
  const own = laufzeit && (await details(laufzeit.appid));
  const path = await api.launcher();
  const exe: string = own?.strShortcutExe || `"${path}"`;
  const dir: string = own ? (own.strShortcutStartDir ?? "") : `"${path.slice(0, path.lastIndexOf("/") + 1)}"`;
  // Ohne Steam-Eintrag für Laufzeit kommt nur, was auf jedem Gerät da ist, und was hier aus einem Store installiert wurde.
  const added = own ? ready : ready.filter((e) => e.network || e.source !== "local");
  for (const e of added) {
    // Kurz nach dem Hochfahren antwortet Steam manchmal zu spät; ein neuer Eintrag stünde dann doppelt da. Beim nächsten Mal ist es klar.
    if (stopped || appids.has(e.gameId!) || silent.has(e.name)) continue;
    await addShortcut(e, exe, dir, async () => {
      created.add(e.gameId!);
      await api.setCreated([...created]);
    });
    changed();
  }
  const wanted = new Set(ready.map((e) => e.gameId!));
  for (const id of [...created]) {
    if (wanted.has(id)) continue;
    const appid = appids.get(id);
    if (appid) SteamClient.Apps.RemoveShortcut(appid);
    appids.delete(id);
    created.delete(id);
    await api.setCreated([...created]);
  }
}

export async function refresh() {
  // Während eines Spiels bleibt die Maschine in Ruhe.
  if (syncing || stopped || Router.MainRunningApp) return;
  syncing = true;
  try {
    // Eine leere Antwort gilt nicht als "alles gelöscht".
    const next = await api.library();
    if (next.length) {
      if (JSON.stringify(next) !== JSON.stringify(entries)) {
        entries = next;
        waiting = false;
        changed();
      }
      await syncShortcuts();
      changed();
      const games = new Map(entries.flatMap((e) => (appidOf(e) ? [[appidOf(e)!, { id: e.gameId!, cover: e.cover }] as const] : [])));
      void giveIcons(games, () => stopped).catch(fail("Symbole"));
      void learnPrints(entries, () => stopped);
    }
  } finally {
    syncing = false;
    waiting = false;
    changed();
  }
}

function setInstall(next: Install | null) {
  if (JSON.stringify(next) === JSON.stringify(install)) return;
  install = next;
  changed();
}

async function poll() {
  const next = await api.installStatus();
  setInstall(next);
  if (stopped || !next) return;
  if (next.state === "running") {
    timers.push(window.setTimeout(() => poll().catch(fail("Installation")), POLL_MS));
    return;
  }
  await api.clearInstall();
  if (next.state === "done") {
    while (syncing) await new Promise((r) => setTimeout(r, 300));
    await refresh();
    setInstall(null);
    toaster.toast({ title: next.name, body: "Ist installiert" });
  } else if (next.state === "failed") {
    toaster.toast({ title: `${next.name} wurde nicht installiert`, body: next.error ?? "" });
  } else setInstall(null);
}

export async function installGame(e: Entry) {
  if (install?.state === "running") {
    if (install.key !== e.key) toaster.toast({ title: "Bitte kurz warten", body: `${install.name} wird gerade installiert` });
    return;
  }
  try {
    setInstall(await api.startInstall(e.key, e.name));
    await poll();
  } catch (err) {
    fail("Installation")(err);
    toaster.toast({ title: `${e.name} wurde nicht installiert`, body: String(err) });
  }
}
function labelOf(mine: Install | null, finishing: boolean): string {
  if (finishing) return "Wird eingerichtet …";
  if (mine?.state === "running") return mine.percent ? `Lädt ${mine.percent} %` : "Wird vorbereitet …";
  return mine?.state === "failed" ? "Nochmal versuchen" : "Installieren";
}
/** Wie weit die Installation dieses Spiels ist und was auf seinem Knopf steht. */
export function installOf(key: string) {
  const mine = install?.key === key ? install : null;
  const running = mine?.state === "running";
  // Fertig geladen, aber noch ohne Steam-Eintrag und Bilder.
  const finishing = mine?.state === "done" || (running && mine?.percent === 100);
  return { loads: running && !finishing, busy: running || finishing, percent: mine?.percent ?? 0, label: labelOf(mine, finishing), error: mine?.state === "failed" ? mine.error : undefined };
}
/** Freier Platz dort, wohin das Spiel käme. */
export function useFree(key: string): number {
  const [free, setFree] = useState(0);
  useEffect(() => {
    const alive = { now: true };
    storeInfo(key).then(
      (x) => alive.now && setFree(x.free),
      (e) => console.error("[heimspiel]", e),
    );
    return () => void (alive.now = false);
  }, [key]);
  return free;
}
export const openStoreGame = (e: Entry) => Navigation.Navigate(`/heimspiel/store/${encodeURIComponent(e.key)}`);
export const cancelInstall = () => api.cancelInstall();

export function startLaufzeit() {
  stopped = false;
  // Die Liste vom letzten Mal steht sofort da; die frische folgt, wenn Steam fertig gestartet ist.
  api
    .libraryCached()
    .then(async (last) => {
      if (stopped || entries.length || !last.length) return;
      entries = last;
      waiting = false;
      await scanShortcuts();
      changed();
    })
    .catch(fail("Gemerkte Bibliothek"));
  timers.push(
    window.setTimeout(() => {
      const run = () => refresh().catch(fail("Abgleich mit Laufzeit"));
      const begin = async () => {
        const there = await api.available();
        if (there && !stopped) {
          timers.push(window.setInterval(run, REFRESH_MS));
          await run();
        } else {
          waiting = false;
          changed();
        }
        if (!there || stopped) return;
        await poll();
      };
      begin().catch((e) => {
        waiting = false;
        changed();
        fail("Laufzeit")(e);
      });
    }, START_DELAY_MS),
  );
}
export function stopLaufzeit() {
  stopped = true;
  timers.forEach((t) => (window.clearTimeout(t), window.clearInterval(t)));
  timers = [];
}
