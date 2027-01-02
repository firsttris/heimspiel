// Steams Innenleben, soweit Heimspiel es anfasst. Muss vor allem anderen geladen werden.
// @ts-expect-error: reine Daten in JavaScript
import { GAMES } from "./daten.mjs";

import { shopFetch } from "./backend";

const SHORTCUT = 1073741824;
const MEDIA = `${location.origin}/medien`;
const nothing = () => undefined;
const handle = () => ({ unregister: nothing });

const games = GAMES.map((g: any) => ({
  appid: g.appid,
  display_name: g.name,
  app_type: 1,
  installed: g.installed,
  rt_last_time_played: g.last,
  minutes_playtime_forever: g.minutes,
  review_percentage_with_bombs: g.rating,
  rt_original_release_date: Math.floor(Date.UTC(g.year, 2, 12) / 1000),
  store_tag: [],
}));
/** Die Programme neben den Reitern und der eine Eintrag, über den alles andere startet. */
const shortcuts = ["Laufzeit", "YouTube", "Konsolenspiel"].map((name, i) => ({ appid: 800000 + i, display_name: name, app_type: SHORTCUT, installed: true, rt_last_time_played: 0 }));
const allApps = [...games, ...shortcuts];
const favorites = new Set<number>(GAMES.filter((g: any) => g.favorite).map((g: any) => g.appid));
const gameOf = (app: any) => GAMES.find((g: any) => g.appid === app.appid);
const art = (kind: string) => (app: any) => {
  const g = gameOf(app);
  return g ? [`${MEDIA}/spiel/${g.id}/${kind}`] : [];
};

const search = { Value: "", listeners: new Set<() => void>() };

Object.assign(window, {
  appStore: {
    allApps,
    GetAppOverviewByAppID: (id: number) => allApps.find((a) => a.appid === id),
    GetCustomVerticalCapsuleURLs: art("cover"),
    GetCachedVerticalCapsuleURL: () => "",
    GetCustomHeroImageURLs: art("hero"),
    GetCustomLogoImageURLs: art("logo"),
  },
  collectionStore: {
    GetCollection: (id: string) => ({ visibleApps: id === "favorite" ? allApps.filter((a) => favorites.has(a.appid)) : allApps }),
    BIsFavorite: (id: number) => favorites.has(id),
    SetAppsAsFavorite: (ids: number[], on: boolean) => ids.forEach((id) => (on ? favorites.add(id) : favorites.delete(id))),
  },
  appDetailsStore: {
    GetAchievements: async (id: number) => {
      const names = ["Erste Schritte", "Kartenleser", "Nachtwanderung", "Alle Lichter an", "Ohne Umweg"];
      return {
        nAchieved: 18 + (id % 7),
        nTotal: 42,
        vecAchievedHidden: [],
        vecHighlight: names.map((strName, i) => ({ strID: String(i), strName, bAchieved: true, rtUnlocked: 1_780_000_000 - i * 86400, strImage: `${MEDIA}/spiel/${GAMES[(id + i) % GAMES.length].id}/cover` })),
      };
    },
  },
  SteamClient: {
    Apps: new Proxy(
      { RegisterForAppDetails: (_id: number, done: (d: unknown) => void) => (window.setTimeout(() => done({ lDiskUsageBytes: 23.4 * 1024 ** 3, strShortcutLaunchOptions: "" })), handle()), AddShortcut: async () => 800002 } as Record<
        string,
        unknown
      >,
      { get: (t, p: string) => t[p] ?? (p.startsWith("RegisterFor") ? handle : nothing) },
    ),
    GameSessions: { RegisterForAppLifetimeNotifications: handle },
    Input: { RegisterForControllerInputMessages: handle, GetConfigForAppAndController: async () => undefined },
    Installs: { OpenInstallWizard: nothing },
    System: {},
  },
  SteamUIStore: { RunningApps: [], OpenPowerMenu: nothing },
  controllerConfiguratorStore: { m_controllerList: [] },
  searchstore: {
    GetSearchText: () => ({
      get Value() {
        return search.Value;
      },
      Subscribe: (f: () => void) => (search.listeners.add(f), { Unsubscribe: () => search.listeners.delete(f) }),
    }),
    SetSearchText: (text: string) => {
      search.Value = text;
      search.listeners.forEach((f) => f());
    },
  },
  LocalizationManager: { LocalizeString: () => undefined },
  FocusNavController: { m_rgAllContexts: [], DispatchVirtualGamepad: nothing, FindAnActiveContext: nothing },
});

// Die Spieleseite fragt Steams Shop direkt.
const real = window.fetch.bind(window);
window.fetch = (input, init) => (String(input).startsWith("https://store.steampowered.com/") ? shopFetch(String(input)) : real(input, init));
