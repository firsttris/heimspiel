// YouTube: die normale Seite, dunkel und mit dem Bild über den ganzen Schirm.
var heimspielSeite = (() => {
  const seen = (e) => !!e && e.getBoundingClientRect().width > 0;
  const find = (q) => [...document.querySelectorAll(q)].find(seen);
  const CARD = "ytd-rich-item-renderer, ytd-video-renderer, yt-lockup-view-model, ytd-compact-video-renderer, ytd-grid-video-renderer";
  const VIDEO = 'a[href*="/watch"]';
  /** Das zuletzt gesehene Video und wann die jetzige Seite kam. */
  let watched, here, arrived = Date.now();
  const playing = () => location.pathname === "/watch" || location.pathname.startsWith("/shorts/");
  const dress = () => {
    arrived = Date.now();
    if (location.pathname === "/watch") watched = new URLSearchParams(location.search).get("v");
    document.documentElement.toggleAttribute("dark", true);
    document.documentElement.classList.toggle("heimspiel-film", location.pathname === "/watch");
    // Der Player misst seine Größe nur nach, wenn sich das Fenster meldet.
    dispatchEvent(new Event("resize"));
  };
  for (const event of ["DOMContentLoaded", "yt-navigate-finish"]) addEventListener(event, dress);
  const video = () => find("#movie_player video, ytd-shorts video, video");
  const dialog = () => find('tp-yt-paper-dialog[aria-modal="true"], ytd-popup-container [role="dialog"], [aria-modal="true"]');
  return {
    name: "YouTube",
    playing,
    video,
    seek: (seconds) => {
      const v = video();
      if (v) v.currentTime = Math.max(0, Math.min((v.duration || Infinity) - 1, v.currentTime + seconds));
    },
    /** Zurück vom Video steht man wieder darauf. Ohne Konto ist die Startseite anfangs leer: dann gleich ins Suchfeld. */
    start: (shown, all) => all.find((t) => watched && t.e.href?.includes(watched)) ?? shown.find((t) => t.e.matches(VIDEO)) ?? shown.find((t) => t.e.matches("input")),
    loading: () => {
      // Die Adresse wechselt, bevor die Seite fertig ist.
      if (here !== location.href) [here, arrived] = [location.href, Date.now()];
      return (Date.now() - arrived < (location.pathname === "/" ? 2500 : 5000) && !find(VIDEO)) || (!!watched && Date.now() - arrived < 2500 && !find(`a[href*="${watched}"]`));
    },
    searchButton: () => find(".ytSearchboxComponentSearchButton, #search-icon-legacy"),
    isRoot: () => location.pathname === "/",
    layer: dialog,
    notice: dialog,
    closeLayer: () => [...dialog().querySelectorAll("button, a[href]")].find(seen),
    nextPage: () => undefined,
    offer: () => find(".ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button, .ytp-autonav-endscreen-upnext-play-button"),
    leavePlayer: () => undefined,
    languages: () => find(".ytp-subtitles-button"),
    /** Ein Video wird mit Bild und Titel umrahmt. */
    card: (e) => e.closest(CARD),
    needless: (e) => playing()
      ? e.matches('[role="slider"], .ytp-fullscreen-button, .ytp-size-button, .ytp-miniplayer-button, .ytp-remote-button, .ytp-mute-button, .ytp-volume-panel, .ytp-title-link, .ytp-title-channel-logo, .html5-video-player, .ytp-time-wrapper, .ytp-time-wrapper *, .ytp-time-display, .ytp-time-display *')
      // Auf jeder Karte zählt nur das Video, nicht Kanal und Menü.
      // Gesucht wird gleich nach dem Tippen.
      : e.matches('#logo, .ytSearchboxComponentSearchButton, .ytSearchboxComponentHost button') || e.closest(CARD) && !e.matches('a[href*="/watch"], a[href*="/shorts/"], a[href*="/playlist"]'),
    pauseButton: ".ytp-play-button",
    controls: () => find("#movie_player"),
  };
})();
