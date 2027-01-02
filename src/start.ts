// Konsolenspiele und Filme kennt Steam nicht; gestartet wird alles über denselben einen Steam-Eintrag.
import { toaster } from "@decky/api";
import { Router } from "@decky/ui";

import { ROM_LAUNCHER, type App, getApp, play } from "./steam";

declare const SteamClient: any;
declare const appStore: any;

export interface Job {
  error?: string;
  script?: string;
  art?: Record<string, { data: string; type: string }>;
}

const SHORTCUT = 1073741824;
const ART_TYPES: Record<string, number> = { cover: 0, hero: 1, logo: 2 };

/** Nur fürs Ladebild: die Konsole, die Nummer des Senders und das Cover. */
interface Extra {
  system?: string;
  channel?: number;
  cover?: string;
}
/** Was zuletzt über den Eintrag startete; Steam kehrt danach auf dessen Seite zurück. */
export const started: { key?: string; page?: "rom" | "film" | "stremio" | "tv" | "mediathek"; name?: string } & Extra = {};
export const isJobRunning = (key: string) => started.key === key && Router.MainRunningApp?.display_name === ROM_LAUNCHER;

const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

async function launcher(script: string): Promise<App> {
  const found = [...appStore.allApps].find((a: any) => a.app_type === SHORTCUT && a.display_name === ROM_LAUNCHER);
  let appid: number | undefined = found?.appid;
  if (!appid) {
    appid = (await SteamClient.Apps.AddShortcut(ROM_LAUNCHER, '"/usr/bin/python3"', '"/usr/bin/"', script)) as number;
    SteamClient.Apps.SetShortcutName(appid, ROM_LAUNCHER);
  }
  SteamClient.Apps.SetShortcutLaunchOptions(appid, script);
  for (let i = 0; i < 20; i++) {
    const app = getApp(appid);
    if (app?.display_name === ROM_LAUNCHER) return app;
    await wait(150);
  }
  throw new Error("Steam hat den Starteintrag nicht angelegt");
}

/** Was gerade vorbereitet wird. Bis Quellen und Bilder da sind, vergehen Sekunden, und ein zweites A bekäme sonst seinen eigenen Start. */
let preparing: { key: string; name: string } | undefined;

/** Startet, was `prepare` bereitlegt; läuft es schon, geht es dort weiter. Meldet, ob es jetzt startet. */
export async function startJob(page: "rom" | "film" | "stremio" | "tv" | "mediathek", key: string, name: string, prepare: () => Promise<Job>, extra: Extra = {}): Promise<boolean> {
  const now = Router.MainRunningApp;
  if (now) {
    if (isJobRunning(key)) play(getApp(Number(now.appid))!);
    else toaster.toast({ title: "Es läuft schon etwas", body: `Beende zuerst ${now.display_name}` });
    return false;
  }
  if (preparing) {
    if (preparing.key !== key) toaster.toast({ title: "Es startet schon etwas", body: preparing.name });
    return false;
  }
  preparing = { key, name };
  try {
    const job = await prepare();
    if (job.error || !job.script) throw new Error(job.error);
    const app = await launcher(job.script);
    // Steams Startbild zeigt so das Richtige; was fehlt, soll nicht vom vorigen stehen bleiben.
    for (const [kind, type] of Object.entries(ART_TYPES)) {
      const pic = job.art?.[kind];
      if (pic) await SteamClient.Apps.SetCustomArtworkForApp(app.appid, pic.data, pic.type, type);
      else await SteamClient.Apps.ClearCustomArtworkForApp(app.appid, type);
    }
    // Spiele rechnet Steam von sich aus auf 1080p hoch, Filme, Live-TV und Mediathek sollen jeden Bildpunkt nutzen.
    SteamClient.Apps.SetAppResolutionOverride(app.appid, page === "rom" ? "Default" : "Native");
    started.key = key;
    started.page = page;
    started.name = name;
    started.system = extra.system;
    started.channel = extra.channel;
    const cover = job.art?.cover;
    started.cover = cover && `data:image/${cover.type};base64,${cover.data}`;
    play(app);
    return true;
  } catch (e) {
    console.error("[heimspiel] Start", e);
    toaster.toast({ title: `${name} startet nicht`, body: e instanceof Error ? e.message : String(e) });
    return false;
  } finally {
    preparing = undefined;
  }
}
