// Steamfremde Einträge dieses Geräts. Läuft Steam im Haus noch woanders, listet es dessen Einträge gleichnamig mit auf.
declare const appStore: any;

export const SHORTCUT = 1073741824;
export const LOCAL_CLIENT = "0";

/** Ob ein Eintrag nur auf anderen Geräten im Netz liegt; die gehören hier nicht hin. */
export function isForeign(a: any): boolean {
  const clients = a.per_client_data;
  return a.app_type === SHORTCUT && !!clients?.length && !clients.some((c: any) => String(c.clientid) === LOCAL_CLIENT);
}

export const ownShortcuts = (): any[] => [...appStore.allApps].filter((a: any) => a.app_type === SHORTCUT && !isForeign(a));
