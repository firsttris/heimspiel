// Was nur für Netflix gilt: woran man den Player erkennt, welche Knöpfe wichtig sind, wo Zurück endet.
var heimspielSeite = (() => {
  const uia = (...names) => names.map((n) => `[data-uia="${n}"]`).join();
  const seen = (e) => !!e && e.getBoundingClientRect().width > 0;
  const find = (q) => [...document.querySelectorAll(q)].find(seen);
  return {
    name: "Netflix",
    playing: () => location.pathname.startsWith("/watch"),
    video: () => document.querySelector("video"),
    /** Spulen muss die Seite selbst, siehe spieler.js. */
    seek: (seconds) => dispatchEvent(new CustomEvent("heimspiel-spulen", { detail: seconds })),
    /** Hier gibt es kein Zurück mehr, nur Beenden. */
    isRoot: () => /^(\/[a-z]{2}(-[a-z]{2})?)?\/(browse|login|profilesgate)?\/?$/i.test(location.pathname),
    /** Liegt etwas über der Seite, bleibt die Auswahl darin. */
    layer: () => find('.previewModal--container, [role="dialog"], [aria-modal="true"]'),
    closeLayer: () => find(uia("previewModal-closebtn", "modal-close-button")),
    nextPage: (from, back) => [...(from.closest(".rowContainer, .slider, section") ?? document.createElement("i")).querySelectorAll(back ? ".handlePrev" : ".handleNext")].find(seen),
    /** Im Player drückt A zuerst diese. */
    offer: () => find(uia("player-skip-intro", "player-skip-recap", "player-skip-preplay", "next-episode-seamless-button", "next-episode-seamless-button-draining", "interrupt-autoplay-continue")),
    leavePlayer: () => find(uia("control-nav-back", "nfplayer-exit")),
    languages: () => find(uia("control-audio-subtitle")),
    /** Unter den Knöpfen des Players: gibt es auf dem Controller schon oder braucht hier niemand. */
    needless: (e) => location.pathname.startsWith("/watch") && e.matches('[role="slider"], [aria-valuemax], [data-uia^="control-fullscreen"], [data-uia^="control-volume"], [data-uia="control-flag"]'),
    pauseButton: '[data-uia^="control-play-pause"]',
    controls: () => find(uia("controls-standard")) ?? find(".watch-video"),
  };
})();
