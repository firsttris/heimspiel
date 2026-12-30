// Was Steam selbst über ein Spiel weiß: Erfolge und Größe.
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

export function sizeText(bytes: number): string {
  if (!bytes) return "";
  const gb = bytes / 1024 ** 3;
  return gb >= 1 ? `${gb.toLocaleString("de-DE", { maximumFractionDigits: 1 })} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
}
