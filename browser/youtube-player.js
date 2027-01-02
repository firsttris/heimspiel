// Der Player über YouTubes Video: Zeitleiste, große Knöpfe und „Als Nächstes“ statt YouTubes Knöpfe für die Maus.
var heimspielPlayer = (() => {
  const SHOWN_MS = 4500;
  const { make } = heimspielLeiste;
  const WATCH = /^\/(watch|shorts\/)/;
  const [TIME, BUTTONS, NEXT] = [0, 1, 2];
  let osd,
    parts,
    row = BUTTONS,
    at = 0,
    next = [],
    until = 0,
    timer,
    subtitles = "";
  let held = 0,
    lastSeek = 0;

  const seen = (e) => !!e && e.getBoundingClientRect().width > 0;
  const shorts = () => location.pathname.startsWith("/shorts/");
  const video = () => (shorts() ? [...document.querySelectorAll("ytd-shorts video")].find(seen) : document.querySelector("#movie_player video"));
  const live = () => !!document.querySelector("#movie_player .ytp-live");
  /** Wo das Video steht; mit `to` springt es vorher dorthin. */
  const state = (to = "") => {
    dispatchEvent(new CustomEvent("heimspiel-stand", { detail: String(to) }));
    return JSON.parse(document.documentElement.dataset.heimspielStand || "null") ?? { now: 0, start: 0, end: 0 };
  };
  const jump = (seconds) => {
    const s = state();
    state(Math.max(s.start, Math.min(s.end - 1, s.now + seconds)));
  };
  const videoId = () => new URLSearchParams(location.search).get("v");
  const clock = (s) => {
    s = Math.max(0, Math.floor(s || 0));
    const [h, m] = [Math.floor(s / 3600), Math.floor(s / 60) % 60];
    return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s % 60).padStart(2, "0")}`;
  };

  /* ---------- Raus ---------- */
  /** Zurück zur Liste, von der man kam, auch nach mehreren Videos hintereinander. */
  function leave() {
    hide();
    const url = location.href;
    const entries = navigation.entries();
    const now = navigation.currentEntry.index;
    const list = entries.slice(0, now).findLastIndex((e) => e.url && !WATCH.test(new URL(e.url).pathname));
    const target = list >= 0 ? entries[list].url : "https://www.youtube.com/";
    if (list >= 0) history.go(list - now);
    else location.href = target;
    // Bleibt YouTube stehen, geht es über die Adresse.
    setTimeout(() => location.href === url && (location.href = target), 1500);
  }

  /* ---------- Was die Knöpfe tun ---------- */
  function toggle() {
    const v = video();
    if (!v) return;
    v.paused ? v.play() : v.pause();
  }
  /** Wer gedrückt hält, kommt schneller voran. */
  function seek(sign) {
    held = Date.now() - lastSeek < 400 ? held + 1 : 0;
    lastSeek = Date.now();
    jump(sign * (held > 14 ? 60 : held > 5 ? 30 : 10));
  }
  const actions = () => [
    [video()?.paused ? "Abspielen" : "Pause", toggle],
    live() ? ["Zum Live-Bild", () => state("live")] : ["Von vorn", () => state(0)],
    ...(subtitles ? [[`Untertitel: ${subtitles}`, () => dispatchEvent(new CustomEvent("heimspiel-untertitel", { detail: "weiter" }))]] : []),
    ...(!live() ? [[`Werbung überspringen: ${heimspielSponsorBlock.enabled() ? "Ein" : "Aus"}`, () => heimspielSponsorBlock.toggle()]] : []),
    ["Später ansehen", () => heimspielLeiste.remember(videoId())],
    ["Zum Kanal", () => (hide(), document.querySelector("ytd-watch-metadata #owner a[href]")?.click())],
  ];
  addEventListener("heimspiel-untertitel-ist", (e) => {
    subtitles = e.detail;
    if (osd) draw();
  });
  heimspielSponsorBlock.onChange(() => {
    if (osd) draw();
  });

  /* ---------- Anzeige ---------- */
  function findNext() {
    const known = new Set([videoId()]);
    return [...document.querySelectorAll('#secondary a[href*="/watch?v="]')]
      .flatMap((link) => {
        const id = new URL(link.href).searchParams.get("v");
        const card = link.closest("yt-lockup-view-model, ytd-compact-video-renderer");
        const title = card?.querySelector("h3, #video-title")?.textContent.trim();
        if (!title || known.has(id)) return [];
        known.add(id);
        return [{ link, id, title }];
      })
      .slice(0, 12);
  }
  function build() {
    parts = Object.fromEntries(["title", "by", "fill", "marks", "track", "now", "all", "buttons", "next"].map((name) => [name, make("div", { className: `hp-${name}` })]));
    parts.track.append(parts.marks, parts.fill);
    osd = make(
      "div",
      { className: "heimspiel-player" },
      parts.title,
      parts.by,
      make("div", { className: "hp-time" }, parts.now, parts.track, parts.all),
      parts.buttons,
      make("div", { className: "hp-head", textContent: "Als Nächstes" }),
      parts.next,
    );
    document.documentElement.append(osd);
  }
  function drawMarks(start, end) {
    const span = end - start;
    const segs = !live() && span > 0 ? heimspielSponsorBlock.segments() : [];
    const key = segs.map((s) => `${s.start}:${s.end}:${s.color}`).join("|");
    if (parts.marks.dataset.key === key) return;
    parts.marks.dataset.key = key;
    parts.marks.replaceChildren(
      ...segs.map((s) => {
        const left = Math.max(0, Math.min(100, (100 * (s.start - start)) / span));
        const width = Math.max(0.4, Math.min(100 - left, (100 * (s.end - s.start)) / span));
        const bar = make("i");
        bar.style.left = `${left}%`;
        bar.style.width = `${width}%`;
        bar.style.background = s.color;
        return bar;
      }),
    );
  }
  function drawTime() {
    const { now, start, end, atLive } = state();
    parts.fill.style.width = `${Math.min(100, (100 * (now - start)) / (end - start || 1))}%`;
    parts.now.textContent = !live() ? clock(now) : atLive || end - now < 20 ? "" : `−${clock(end - now)}`;
    parts.all.textContent = live() ? "LIVE" : clock(end);
    drawMarks(start, end);
  }
  function draw() {
    const list = actions();
    if (row === BUTTONS) at = Math.min(at, list.length - 1);
    parts.title.textContent = document.querySelector("ytd-watch-metadata h1")?.textContent.trim() ?? "";
    parts.by.textContent = document.querySelector("ytd-watch-metadata #owner ytd-channel-name a")?.textContent.trim() ?? "";
    parts.buttons.replaceChildren(...list.map(([text], i) => make("span", { textContent: text, className: row === BUTTONS && i === at ? "da" : "" })));
    parts.track.classList.toggle("da", row === TIME);
    osd.classList.toggle("hp-more", row === NEXT);
    [...parts.next.children].forEach((e, i) => e.classList.toggle("da", row === NEXT && i === at));
    if (row === NEXT) parts.next.style.transform = `translateX(${-Math.max(0, Math.min(at - 1, next.length - 4)) * 400}px)`;
    drawTime();
  }
  function show(onRow) {
    if (!osd) build();
    if (!osd.classList.contains("da") || onRow !== undefined) {
      if (!osd.classList.contains("da")) {
        next = findNext();
        parts.next.replaceChildren(...next.map((n) => make("div", {}, make("img", { src: `https://i.ytimg.com/vi/${n.id}/mqdefault.jpg` }), make("p", { textContent: n.title }))));
        parts.next.style.transform = "";
        dispatchEvent(new CustomEvent("heimspiel-untertitel", { detail: "" }));
      }
      if (onRow !== undefined && onRow !== row) [row, at] = [onRow, 0];
    }
    osd.classList.add("da");
    until = Date.now() + SHOWN_MS;
    draw();
    timer ??= setInterval(() => {
      // Solange pausiert ist oder man in den Vorschlägen stöbert, bleibt alles stehen.
      if (!WATCH.test(location.pathname) || (Date.now() > until && !video()?.paused && row !== NEXT)) hide();
      else drawTime();
    }, 250);
  }
  function hide() {
    osd?.classList.remove("da", "hp-more");
    clearInterval(timer);
    timer = undefined;
    [row, at] = [BUTTONS, 0];
  }
  const open = () => !!osd?.classList.contains("da");

  /* ---------- Tasten ---------- */
  function press(what) {
    if (what === "B") return row === NEXT ? hide() : leave();
    if (shorts()) {
      if (what === "A") toggle();
      else if (what === "hoch" || what === "runter") document.querySelector(`#navigation-button-${what === "hoch" ? "up" : "down"} button`)?.click();
      return;
    }
    // „Video pausiert. Weiterschauen?“ und Werbung zum Überspringen
    const ask = what === "A" && [...document.querySelectorAll("yt-confirm-dialog-renderer #confirm-button button, .ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button")].find(seen);
    if (ask) return ask.click();
    // ◀ hat auch die Fernbedienung; gleich nach einem Sprung heißt es „doch ansehen“.
    if ((what === "L1" || what === "links") && !open() && heimspielSponsorBlock.undo()) return;
    if (what === "X") return heimspielLeiste.remember(videoId());
    if (what === "Y") return (show(), dispatchEvent(new CustomEvent("heimspiel-untertitel", { detail: "weiter" })));
    if (what === "start") return open() ? hide() : show(BUTTONS);
    const side = { links: -1, rechts: 1, L2: -6, R2: 6, L1: -1, R1: 1 }[what];
    if (!open()) {
      if (side) seekBy(side);
      else if (what === "A") toggle();
      return show(side ? TIME : BUTTONS);
    }
    if (what === "L2" || what === "R2" || (side && row === TIME)) return (seekBy(side), show(TIME));
    if (side) at = Math.max(0, Math.min((row === NEXT ? next : actions()).length - 1, at + side));
    else if (what === "hoch" && row > TIME) return show(row - 1);
    else if (what === "runter" && row < (next.length ? NEXT : BUTTONS)) return show(row + 1);
    else if (what === "A") {
      if (row === NEXT) {
        const { link } = next[at];
        hide();
        return link.click();
      }
      row === TIME ? toggle() : actions()[at][1]();
      if (!open()) return;
      // Abspielen meldet sich erst einen Moment später.
      setTimeout(() => open() && draw(), 150);
    }
    show();
  }
  const seekBy = (side) => (Math.abs(side) === 1 ? seek(side) : jump(side * 10));
  return { press, hide };
})();
