// Steamfremde Einträge dieses Geräts. Läuft Steam im Haus noch woanders, listet es dessen Einträge gleichnamig mit auf.
declare const appStore: any;

export const SHORTCUT = 1073741824;
export const LOCAL_CLIENT = "0";

/** So meldet Steam, was ein ausgeschaltetes Gerät zurückgelassen hat: ohne dessen Namen, als läge es hier, nur nicht startbar. */
const LEFT_BEHIND = 14;
const isHere = (c: any) => String(c.clientid) === LOCAL_CLIENT && (c.display_status !== LEFT_BEHIND || !!c.is_available_on_current_platform);

/** Ob ein Eintrag nur auf anderen Geräten im Netz liegt; die gehören hier nicht hin. */
export function isForeign(a: any): boolean {
  const clients = a.per_client_data;
  return a.app_type === SHORTCUT && !!clients?.length && !clients.some(isHere);
}

export const ownShortcuts = (): any[] => [...appStore.allApps].filter((a: any) => a.app_type === SHORTCUT && !isForeign(a));
