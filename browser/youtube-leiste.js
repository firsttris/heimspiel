// Die Leiste über YouTube: feste Punkte statt wechselnder Themen, und rechts, wer gerade schaut.
var heimspielLeiste = (() => {
  // Die Trend-Seite hat YouTube abgeschafft. Ersatz: deutsche Videos dieser Woche, die meistgesehenen zuerst.
  const TRENDS = "/results?search_query=deutsch&sp=CAMSBAgDEAE%253D";
  const TABS = [
    ["Start", "/"],
    ["Abos", "/feed/subscriptions"],
    ["Live", "/channel/UC4R8DWoMoI7CAwX8_LjQHig"],
    ["Nachrichten", "/channel/UCYfdidRxbB8Qhf0Nx7ioOYw"],
    ["Trends", TRENDS],
    ["Verlauf", "/feed/history"],
    ["Später ansehen", "/playlist?list=WL"],
    ["Playlists", "/feed/playlists"],
  ];
  const STORE = "heimspiel-personen";
  const GOAL = "heimspiel-ziel";
  let bar,
    button,
    people = [],
    dialog,
    note;

  const make = (tag, props = {}, ...children) => {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...children);
    return e;
  };
  const isAt = (url) => {
    const [path, query] = url.split("?");
    return (
      location.pathname === path &&
      (!query || new URLSearchParams(location.search).get(path === "/results" ? "sp" : "list") === decodeURIComponent(new URLSearchParams(query).get(path === "/results" ? "sp" : "list")) || location.search.includes(query))
    );
  };
  const go = (url) => dispatchEvent(new CustomEvent("heimspiel-geh", { detail: url }));
  const entry = ([text, url]) => make("button", { textContent: text, onclick: () => go(url) });
  const here = () => TABS.findIndex(([, url]) => isAt(url));

  /* ---------- Wer schaut ---------- */
  /** Wer es wirklich ist, sagt die Seite selbst (youtube-seite.js). */
  const isOn = (p) => p.name === document.documentElement.dataset.heimspielWer;
  /** YouTube merkt sich die Person auch je Fenster; ohne das Vergessen bliebe trotz Wechsel die alte. */
  const leave = (url) => {
    sessionStorage.removeItem("session_logininfo");
    location.href = url;
  };
  function become(p) {
    if (signedIn()) return leave(p.url);
    // Google meldet zuerst die Hauptperson an; arrive() macht danach weiter.
    sessionStorage.setItem(GOAL, p.name);
    leave(viaGoogle(p.url));
  }
  /** Nach der Anmeldung bei Google bleibt YouTube auf einer Zwischenseite stehen. */
  function arrive() {
    const goal = people.find((p) => p.name === sessionStorage.getItem(GOAL));
    sessionStorage.removeItem(GOAL);
    if (goal && signedIn() && !isOn(goal)) leave(goal.url);
    else if (location.pathname === "/signin_prompt") location.replace("/");
  }
  const signedIn = () => /(^|; )(SAPISID|__Secure-3PAPISID)=/.test(document.cookie);
  /** Über Googles noch bestehende Anmeldung zu YouTube, ohne Passwort. */
  const viaGoogle = (url) => {
    const next = new URLSearchParams({ action_handle_signin: "true", app: "desktop", hl: "de", next: url });
    const user = new URLSearchParams(url.split("?")[1]).get("authuser") ?? "0";
    return `https://accounts.google.com/ServiceLogin?${new URLSearchParams({ service: "youtube", uilel: "3", passive: "true", authuser: user, continue: `https://www.youtube.com/signin?${next}` })}`;
  };
  /** Nach dem Wechsel auf die Startseite, nicht auf die Liste der vorigen Person. */
  const home = (url) => {
    const [path, query] = url.split("?");
    const all = new URLSearchParams(query);
    all.set("next", "https://www.youtube.com/");
    return `${path}?${all}`;
  };
  async function load() {
    // Ohne Konto nennt YouTube niemanden; dann stehen zur Wahl, die zuletzt bekannt waren.
    if (!signedIn()) return;
    try {
      const text = await (await fetch("/getAccountSwitcherEndpoint", { credentials: "include" })).text();
      const found = [];
      (function walk(x) {
        if (!x || typeof x !== "object") return;
        const a = x.accountItem ?? x.accountItemRenderer;
        if (!a) return Object.values(x).forEach(walk);
        const url = a.serviceEndpoint?.selectActiveIdentityEndpoint?.supportedTokens?.find((t) => t.accountSigninToken)?.accountSigninToken.signinUrl;
        if (url) found.push({ name: a.accountName?.simpleText ?? a.accountName?.runs?.[0]?.text ?? "?", photo: a.accountPhoto?.thumbnails?.at(-1)?.url, url: home(url) });
      })(JSON.parse(text.slice(text.indexOf("{"))));
      if (found.length) people = found;
      localStorage.setItem(STORE, JSON.stringify(people));
    } catch (e) {
      console.warn("[heimspiel] Konten", e);
    }
    draw();
  }
  const face = (p) => (p?.photo ? make("img", { src: p.photo, referrerPolicy: "no-referrer" }) : make("i", { textContent: p ? p.name[0] : "?" }));
  function choosePerson() {
    const now = people.find(isOn);
    const card = (picture, name, run, on) => make("button", { className: on ? "da" : "", onclick: () => (close(), on || run()) }, picture, make("span", { textContent: name }));
    dialog = make(
      "div",
      { className: "heimspiel-personen" },
      make("h1", { textContent: "Wer schaut gerade?" }),
      make(
        "div",
        {},
        ...people.map((p) => card(face(p), p.name, () => become(p), isOn(p))),
        card(make("i", { textContent: "–" }), "Ohne Konto", () => chrome.runtime.sendMessage("ohne-konto", () => leave("/")), !now),
        card(make("i", { textContent: "+" }), "Hinzufügen", () => leave(`https://accounts.google.com/AddSession?service=youtube&continue=${encodeURIComponent("https://www.youtube.com/signin?action_handle_signin=true&next=%2F")}`)),
      ),
    );
    document.documentElement.append(dialog);
  }
  const close = () => {
    dialog?.remove();
    dialog = undefined;
  };

  /* ---------- Anzeige ---------- */
  function draw() {
    if (!bar) return;
    const at = here();
    [...bar.querySelectorAll("nav button")].forEach((b, i) => b.classList.toggle("da", i === at));
    document.documentElement.classList.toggle("heimspiel-punkt", at >= 0);
    document.documentElement.classList.toggle("heimspiel-suche", at < 0 && location.pathname === "/results");
    const now = people.find(isOn);
    button.replaceChildren(make("span", { textContent: now?.name ?? "Ohne Konto" }), face(now));
  }
  function build() {
    if (bar) return;
    people = JSON.parse(localStorage.getItem(STORE) ?? "[]");
    button = make("button", { className: "person", onclick: choosePerson });
    bar = make("div", { className: "heimspiel-leiste" }, make("nav", {}, ...TABS.map(entry)), button);
    document.documentElement.append(bar);
    arrive();
    draw();
    void load();
  }
  /** Die Karte in „Später ansehen“, um die es gerade geht. Entfernt bleibt sie blass stehen: nochmal X holt sie zurück. */
  let leaving, fade;
  function say(text) {
    note ??= make("div", { className: "heimspiel-notiz" });
    note.textContent = text;
    document.documentElement.append(note);
    clearTimeout(fade);
    fade = setTimeout(() => note.remove(), 2200);
  }
  addEventListener("heimspiel-gemerkt", (e) => {
    if (e.detail !== "fehler") leaving?.classList.toggle("heimspiel-weg", e.detail === "entfernt");
    leaving = undefined;
    say({ gemerkt: "Für später gemerkt", entfernt: "Entfernt · X holt es zurück", fehler: "Das hat nicht geklappt" }[e.detail]);
  });

  return {
    build,
    draw,
    close,
    make,
    remember: (id) => (people.some(isOn) ? dispatchEvent(new CustomEvent("heimspiel-merken", { detail: id })) : say("Zum Merken bitte erst anmelden")),
    dialog: () => dialog,
    active: () => bar?.querySelector("nav button.da"),
    /** L1/R1: zum Nachbarn, von einer Seite ohne eigenen Punkt zu „Start“. */
    turn: (by) => {
      const at = here();
      go(TABS[at < 0 ? 0 : (at + by + TABS.length) % TABS.length][1]);
    },
    keep: (link) => {
      const id = link?.href?.match(/[?&]v=([\w-]+)/)?.[1];
      if (!id) return;
      if (!people.some(isOn)) return say("Zum Merken bitte erst anmelden");
      leaving = isAt("/playlist?list=WL") ? link.closest("ytd-playlist-video-renderer") : undefined;
      const remove = leaving && !leaving.classList.contains("heimspiel-weg");
      dispatchEvent(new CustomEvent("heimspiel-merken", { detail: id + (remove ? " weg" : "") }));
    },
  };
})();
