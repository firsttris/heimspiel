// Prime Video auf amazon.de. Der Laden drumherum bleibt zu: Am Fernseher soll niemand aus Versehen einkaufen.
var heimspielSeite = (() => {
  const START = "/gp/video/storefront";
  const inside = () => /^\/(gp\/video|ap|ax|errors)(\/|$)/.test(location.pathname);
  if (!inside()) location.replace(START);
  const seen = (e) => !!e && e.getBoundingClientRect().width > 0;
  const find = (q, root = document) => [...root.querySelectorAll(q)].find(seen);
  const player = () => [...document.querySelectorAll(".dv-player-fullscreen, #dv-web-player, .webPlayerSDKContainer")].find((e) => e.getBoundingClientRect().height > innerHeight * 0.8 && e.querySelector("video")?.src);
  // Die Klassen im Player sind Zufallsnamen; verlässlich ist nur die Beschriftung.
  const labelled = (words) => [...(player()?.querySelectorAll("button, [role=button]") ?? [])].find((e) => seen(e) && words.test((e.ariaLabel || e.innerText || "").trim()));
  const video = () => [...(player()?.querySelectorAll("video") ?? [])].sort((a, b) => b.videoWidth - a.videoWidth)[0];
  return {
    name: "Prime Video",
    playing: () => !!player(),
    video,
    seek: (seconds) => {
      const v = video();
      if (v) v.currentTime = Math.max(0, v.currentTime + seconds);
    },
    isRoot: () => location.pathname === START || location.pathname.startsWith("/ap/"),
    layer: () => find('[role="dialog"], [aria-modal="true"]'),
    closeLayer: () => find('[role="dialog"] button[aria-label*="chließen"], [aria-modal="true"] button[aria-label*="chließen"]'),
    nextPage: (from, back) => {
      const row = from.closest('[data-testid*="carousel"], section, ul')?.closest("section, div");
      return row && find(back ? '[data-testid*="left-arrow"], [aria-label*="Zurück"], [aria-label*="Vorherige"]' : '[data-testid*="right-arrow"], [aria-label*="Weiter"], [aria-label*="Nächste"]', row);
    },
    offer: () => labelled(/(Intro|Vorspann|Rückblick|Zusammenfassung|Werbung|Anzeige).*überspringen|^Überspringen|^Nächste Folge (ansehen|abspielen|startet)|^Jetzt ansehen/i),
    leavePlayer: () => labelled(/^Player schließen/i),
    languages: () => labelled(/^(Untertitel|Audio|Einstellungen)/i),
    needless: (e) => !!player() && (!e.matches("button, a[href], input, [role=button], [role=option], [role=menuitemradio], [role=radio]") || /^(Mute|Ton|Stumm|Bild-in-Bild|Vollbild|In Szene)/i.test(e.ariaLabel || e.innerText || "")),
    pauseButton: '[aria-label="Pause"], [aria-label="Wiedergabe"], [aria-label="Abspielen"]',
    controls: player,
  };
})();
