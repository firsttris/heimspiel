// YouTube: die normale Seite, dunkel und mit dem Bild über den ganzen Schirm.
var heimspielSeite = (() => {
  // Dunkel über YouTubes eigene Einstellung. Nur die Seite umzufärben hielte YouTube bei jedem Wechsel für
  // ein neues Design und lüde alles neu.
  const DARK = 0x400,
    LIGHT = 0x80000;
  const wish = new URLSearchParams(document.cookie.match(/(?:^|; )PREF=([^;]*)/)?.[1]);
  const flags = parseInt(wish.get("f6") || "0", 16);
  if (!(flags & DARK) || flags & LIGHT) {
    wish.set("f6", ((flags & ~LIGHT) | DARK).toString(16));
    document.cookie = `PREF=${wish}; domain=.youtube.com; path=/; max-age=31536000; secure`;
    if (document.cookie.includes(`PREF=${wish}`)) location.reload();
  }
  const seen = (e) => !!e && e.getBoundingClientRect().width > 0;
  const find = (q) => [...document.querySelectorAll(q)].find(seen);
  const CARD = "ytd-rich-item-renderer, ytd-video-renderer, yt-lockup-view-model, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-playlist-video-renderer";
  const VIDEO = 'a[href*="/watch"]';
  /** Wo es keine Videos gibt: Playlists und Kanäle. */
  const CONTENT = '#content a[href*="/playlist?"], #content a[href^="/@"]';
  /** Das zuletzt gesehene Video und wann die jetzige Seite kam. */
  let watched,
    here,
    arrived = Date.now();
  const playing = () => location.pathname === "/watch" || location.pathname.startsWith("/shorts/");
  const dress = () => {
    arrived = Date.now();
    if (location.pathname === "/watch") watched = new URLSearchParams(location.search).get("v");
    document.documentElement.classList.toggle("heimspiel-film", location.pathname === "/watch");
    // Der Player misst seine Größe nur nach, wenn sich das Fenster meldet.
    dispatchEvent(new Event("resize"));
    heimspielPlayer.hide();
    heimspielLeiste.build();
    heimspielLeiste.draw();
  };
  for (const event of ["DOMContentLoaded", "yt-navigate-finish"]) addEventListener(event, dress);
  const video = () => find("#movie_player video, ytd-shorts video, video");
  const dialog = () => heimspielLeiste.dialog() ?? find('tp-yt-paper-dialog[aria-modal="true"], ytd-popup-container [role="dialog"], [aria-modal="true"]');
  return {
    name: "YouTube",
    playing,
    video,
    /** Im Video gelten eigene Tasten, siehe youtube-player.js. */
    player: heimspielPlayer.press,
    /** Zurück vom Video steht man wieder darauf. Ohne Konto ist die Startseite anfangs leer: dann gleich ins Suchfeld. */
    start: (shown, all) => all.find((t) => watched && t.e.href?.includes(watched)) ?? shown.find((t) => t.e.matches(VIDEO)) ?? shown.find((t) => t.e.matches(CONTENT)) ?? shown.find((t) => t.e === heimspielLeiste.active()),
    loading: () => {
      // Die Adresse wechselt, bevor die Seite fertig ist.
      if (here !== location.href) [here, arrived] = [location.href, Date.now()];
      return (Date.now() - arrived < (location.pathname === "/" ? 2500 : 5000) && !find(`:is(${VIDEO}, ${CONTENT})`)) || (!!watched && Date.now() - arrived < 2500 && !find(`a[href*="${watched}"]`));
    },
    searchButton: () => find(".ytSearchboxComponentSearchButton, #search-icon-legacy"),
    isRoot: () => location.pathname === "/",
    layer: dialog,
    closeLayer: () => (heimspielLeiste.dialog() ? { click: heimspielLeiste.close } : [...dialog().querySelectorAll("button, a[href]")].find(seen)),
    tab: heimspielLeiste.turn,
    keep: heimspielLeiste.keep,
    nextPage: () => undefined,
    /** Ein Video wird mit Bild und Titel umrahmt. */
    card: (e) => e.closest(`${CARD}, .ytSearchboxComponentInputBox`),
    // Auf jeder Karte zählt nur das Video, nicht Kanal und Menü. Gesucht wird gleich nach dem Tippen.
    needless: (e) => e.matches("#logo, .ytSearchboxComponentSearchButton, .ytSearchboxComponentHost button") || (e.closest(CARD) && !e.matches('a[href*="/watch"], a[href*="/shorts/"], a[href*="/playlist"]')),
    controls: () => undefined,
  };
})();
