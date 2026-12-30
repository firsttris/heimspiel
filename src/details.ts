// Zusatzdaten für die Detailseite: aus Steam selbst und aus dem Shop.
import { App, isShortcut } from "./steam";

declare const appDetailsStore: any;
declare const SteamClient: any;

export interface Achievement {
  strID: string;
  strName: string;
  strImage: string;
  rtUnlocked: number;
}
export interface Local {
  achieved: number;
  total: number;
  latest: Achievement[];
  bytes: number;
}
export interface Store {
  text: string;
  tags: string[];
  shots: { small: string; full: string }[];
}

export async function loadLocal(a: App): Promise<Local> {
  const details: any = await new Promise((resolve) => {
    const timer = window.setTimeout(() => done(null), 5000);
    let sub: any;
    const done = (d: any) => {
      window.clearTimeout(timer);
      window.setTimeout(() => sub?.unregister?.(), 0);
      resolve(d);
    };
    try {
      sub = SteamClient.Apps.RegisterForAppDetails(a.appid, done);
    } catch {
      done(null);
    }
  });
  let ach: any = null;
  if (!isShortcut(a)) {
    try {
      ach = await appDetailsStore.GetAchievements(a.appid);
    } catch {
      // Spiel ohne Erfolge
    }
  }
  const got: Achievement[] = [...(ach?.vecHighlight ?? []), ...(ach?.vecAchievedHidden ?? [])].filter((x: any) => x.bAchieved);
  const unique = [...new Map(got.map((x) => [x.strID, x])).values()].sort((x, y) => y.rtUnlocked - x.rtUnlocked);
  return { achieved: ach?.nAchieved ?? 0, total: ach?.nTotal ?? 0, latest: unique.slice(0, 5), bytes: Number(details?.lDiskUsageBytes ?? 0) };
}

const cache = new Map<number, Store>();

function plain(html: string): string {
  const el = new DOMParser().parseFromString(html, "text/html");
  return (el.body.textContent ?? "").replace(/\uFEFF/g, "").trim();
}

export async function loadStore(a: App): Promise<Store | undefined> {
  if (isShortcut(a)) return undefined;
  const known = cache.get(a.appid);
  if (known) return known;
  const res = await fetch(`https://store.steampowered.com/api/appdetails?appids=${a.appid}&l=german`);
  const d = (await res.json())?.[a.appid]?.data;
  if (!d) return undefined;
  const year = String(d.release_date?.date ?? "").match(/\d{4}/)?.[0];
  const store: Store = {
    text: plain(d.short_description ?? ""),
    tags: [year, d.developers?.[0], ...(d.genres ?? []).slice(0, 3).map((g: any) => g.description)].filter(Boolean),
    shots: (d.screenshots ?? []).slice(0, 8).map((s: any) => ({ small: s.path_thumbnail, full: s.path_full })),
  };
  cache.set(a.appid, store);
  return store;
}

export function sizeText(bytes: number): string {
  if (!bytes) return "";
  const gb = bytes / 1024 ** 3;
  return gb >= 1 ? `${gb.toLocaleString("de-DE", { maximumFractionDigits: 1 })} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
}
