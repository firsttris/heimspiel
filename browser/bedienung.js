// Bedient eine Seite mit Controller oder Pfeiltasten: wandernder Rahmen, Zurück, Bildschirmtastatur, Player.
(() => {
  const page = heimspielSeite;
  const keys = heimspielTastatur;
  const CAN = 'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="link"], [role="option"], [role="menuitem"], [role="tab"], [tabindex]:not([tabindex="-1"])';
  const TEXT = /^(text|email|password|search|tel|number|url)?$/;
  /** So lange bleibt die Auswahl im Player nach dem letzten Tastendruck. */
  const CONTROLS_MS = 5000;
  /** Im Player, und kein Hinweis der Seite liegt darüber. */
  const watching = () => page.playing() && !page.notice?.();
  let chosen,
    frame,
    question,
    controlsUntil = 0;
  /** Worauf die Auswahl stand, bevor sich etwas über die Seite legte. */
  let below;

  /* ---------- Was man auswählen kann ---------- */
  function visible(e) {
    const r = e.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || e.disabled || e.closest('[aria-hidden="true"], [inert]')) return;
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return;
    // Was ein Rahmen abschneidet, der sich nicht scrollen lässt, ist gerade nicht da.
    const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const style = getComputedStyle(p);
      if (style.position === "fixed") break;
      if (style.overflowX !== "hidden" && style.overflowY !== "hidden") continue;
      const b = p.getBoundingClientRect();
      if (style.overflowX === "hidden" && (x < b.left || x > b.right)) return;
      if (style.overflowY === "hidden" && (y < b.top || y > b.bottom)) return;
    }
    return r;
  }
  function targets() {
    const root = (watching() ? page.controls() : page.layer()) ?? document;
    const all = [...root.querySelectorAll(CAN)]
      .filter((e) => !page.needless(e))
      .map((e) => ({ e, r: visible(e) }))
      .filter((t) => t.r);
    // Bild, Titel und Kasten einer Karte führen oft zum selben Ziel: Das größte davon reicht.
    const biggest = new Map();
    for (const t of all) {
      const to = t.e.matches("a[href]") && t.e.getAttribute("href").replace(/[?&](ref|ref_|pp)=[^&]*/g, "");
      const card = to && t.e.closest("article, li, ytd-rich-item-renderer, ytd-video-renderer, yt-lockup-view-model, ytd-compact-video-renderer");
      if (!card) continue;
      const known = biggest.get(card) ?? biggest.set(card, new Map()).get(card);
      const size = t.r.width * t.r.height;
      const other = known.get(to);
      if (other && other.size >= size) t.twin = true;
      else {
        if (other) other.t.twin = true;
        known.set(to, { t, size });
      }
    }
    // Ein Knopf in einem gleich großen Kasten zählt nur einmal.
    return all.filter((t) => !t.twin && !all.some((o) => o !== t && t.e.contains(o.e) && Math.abs(o.r.width - t.r.width) < 14 && Math.abs(o.r.height - t.r.height) < 14));
  }
  function first(list) {
    const shown = list.filter((t) => t.r.top >= 0 && t.r.bottom <= innerHeight);
    // Auf einer Filmseite steht man gleich auf „Abspielen“, sonst in einem Textfeld oder auf dem ersten Bild.
    return (
      shown.find((t) => /^(Jetzt ansehen|Abspielen|Fortsetzen|Weiterschauen|Folge \d+ (ansehen|fortsetzen))/i.test((t.e.innerText || t.e.ariaLabel || "").trim()) && t.r.top > 90) ??
      shown.find((t) => t.e.matches("input") && t.r.top > 90) ??
      page.start?.(shown, list) ??
      shown.find((t) => t.r.top > 90) ??
      shown[0] ??
      list[0]
    );
  }
  function neighbour(list, from, way) {
    const side = way === "links" || way === "rechts";
    const sign = way === "links" || way === "hoch" ? -1 : 1;
    const [near, far, a, b] = side ? ["left", "right", "top", "bottom"] : ["top", "bottom", "left", "right"];
    let best,
      least = Infinity;
    for (const t of list) {
      if (t.e === chosen) continue;
      const ahead = sign > 0 ? t.r[near] - from[far] : from[near] - t.r[far];
      const size = Math.min(from[far] - from[near], t.r[far] - t.r[near]);
      if (ahead < -size / 2) continue;
      const aside = Math.max(0, t.r[a] - from[b], from[a] - t.r[b]);
      // Zur Seite bleibt man in seiner Reihe.
      if (side && aside > 0) continue;
      const middle = Math.abs((t.r[a] + t.r[b]) / 2 - (from[a] + from[b]) / 2);
      const cost = Math.max(0, ahead) * (side ? 1 : 3) + aside + middle * 0.3;
      if (cost < least) [best, least] = [t, cost];
    }
    return best;
  }
  function choose(e) {
    chosen = e;
    if (!e) return;
    e.focus({ preventScroll: true });
    if (!watching()) e.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
  }
  function move(way, again = true) {
    const list = targets();
    const from = chosen?.isConnected && visible(chosen);
    if (!from) return choose(first(list)?.e);
    const next = neighbour(list, from, way);
    if (next) return choose(next.e);
    if (way === "hoch" && !watching()) return scrollTo({ top: 0, behavior: "smooth" });
    const turn = again && (way === "links" || way === "rechts") && page.nextPage(chosen, way === "links");
    if (!turn) return;
    turn.click();
    setTimeout(() => move(way, false), 900);
  }
  function press(e) {
    if (!e?.isConnected) return move("runter");
    if (e.matches("textarea") || (e.matches("input") && TEXT.test(e.type))) return keys.open(e, () => afterTyping(e));
    if (e.matches("select")) {
      e.selectedIndex = (e.selectedIndex + 1) % e.options.length;
      return e.dispatchEvent(new Event("change", { bubbles: true }));
    }
    e.click();
  }
  /** Nach „Fertig“ ins nächste leere Feld, sonst auf den Knopf des Formulars. */
  function afterTyping(e) {
    // Eine Suche startet gleich.
    const search = e.value && (page.searchButton?.() ?? (/search|query|phrase/i.test(e.name) && e.form?.querySelector('button[type="submit"], input[type="submit"]')));
    if (search) {
      chosen = undefined;
      return search.click();
    }
    const fields = [...(e.form?.elements ?? [])].filter((x) => visible(x));
    choose(fields.slice(fields.indexOf(e) + 1).find((x) => (x.matches("input") && TEXT.test(x.type) && !x.value) || x.type === "submit") ?? e);
  }

  /* ---------- Zurück und Beenden ---------- */
  function ask() {
    question = Object.assign(document.createElement("div"), { className: "heimspiel-decke" });
    question.innerHTML = '<div class="heimspiel-frage"><span></span><p>A beenden · B bleiben</p></div>';
    question.querySelector("span").textContent = `${page.name} beenden?`;
    document.documentElement.append(question);
  }
  function back() {
    if (watching()) {
      if (Date.now() < controlsUntil) return void (controlsUntil = 0);
      // Der Knopf zum Schließen ist erst da, wenn die Steuerleiste zu sehen ist.
      wake();
      return void setTimeout(() => {
        const leave = page.leavePlayer();
        leave ? leave.click() : history.back();
      }, 350);
    }
    if (page.layer()) {
      const close = page.closeLayer();
      return close ? close.click() : history.back();
    }
    if (page.isRoot() || history.length < 2) return ask();
    history.back();
  }

  /* ---------- Player ---------- */
  /** Blendet die Steuerleiste der Seite ein. Ein einzelner Ruck genügt manchen Playern nicht. */
  const wake = () => {
    const target = document.elementFromPoint(innerWidth / 2, innerHeight / 2) ?? document.body;
    for (let i = 0; i < 4; i++) setTimeout(() => target.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, composed: true, clientX: innerWidth / 2 + i * 15, clientY: innerHeight / 2, movementX: 15 })), i * 40);
  };
  const seek = (seconds) => {
    wake();
    page.seek(seconds);
  };
  function play(what) {
    if (Date.now() < controlsUntil && !/^[LRB]/.test(what)) {
      controlsUntil = Date.now() + CONTROLS_MS;
      wake();
      return what === "A" ? press(chosen) : move(what);
    }
    const video = page.video();
    if (what === "A") {
      const offer = page.offer();
      if (offer) offer.click();
      else if (video) {
        video.paused ? video.play() : video.pause();
        wake();
      }
    } else if (what === "links" || what === "rechts") seek(what === "links" ? -10 : 10);
    else if (what === "L2" || what === "R2") seek(what === "L2" ? -60 : 60);
    else if (what === "hoch" || what === "runter" || what === "Y") {
      controlsUntil = Date.now() + CONTROLS_MS;
      wake();
      setTimeout(() => {
        const list = targets();
        const languages = what === "Y" && page.languages();
        if (languages) languages.click();
        choose(languages || list.find((t) => t.e.matches(page.pauseButton))?.e || first(list)?.e);
      }, 450);
    } else if (what === "B") back();
  }

  /* ---------- Tasten ---------- */
  function on(what) {
    if (question) {
      if (what === "A") chrome.runtime.sendMessage("ende");
      else if (what !== "B") return;
      question.remove();
      return void (question = undefined);
    }
    if (what === "play") {
      const video = watching() && (page.video?.() ?? document.querySelector("video"));
      if (!video) return;
      video.paused ? video.play() : video.pause();
      return wake();
    }
    if (keys.isOpen) return keys.press(what);
    if (watching()) return page.player ? page.player(what) : play(what);
    if (what === "A") press(chosen);
    else if (what === "B") back();
    else if (/^(links|rechts|hoch|runter)$/.test(what)) move(what);
    else if (what === "L1" || what === "R1") {
      chosen = undefined;
      page.tab?.(what === "L1" ? -1 : 1);
    } else if (what === "X") page.keep?.(chosen);
    else if (what === "L2" || what === "R2") scrollBy({ top: (what === "L2" ? -0.8 : 0.8) * innerHeight, behavior: "smooth" });
  }
  // Die Controller kommen als Tasten an, siehe py/fernbedienung.py.
  const KEYS = { ArrowLeft: "links", ArrowRight: "rechts", ArrowUp: "hoch", ArrowDown: "runter", Enter: "A", Escape: "B", F13: "X", F14: "Y", F15: "L1", F16: "R1", F17: "start", F18: "L2", F19: "R2", F20: "play" };
  for (const kind of ["keydown", "keyup"])
    addEventListener(
      kind,
      (e) => {
        const what = KEYS[e.code];
        if (!e.isTrusted || !what) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (kind === "keydown") on(what);
      },
      true,
    );

  function draw(now) {
    const layer = !watching() && page.layer();
    if (layer && !layer.contains(chosen)) {
      const t = first(targets());
      if (t) {
        below ??= chosen;
        choose(t.e);
      }
    } else if (!layer && below) {
      if (below.isConnected && !watching()) choose(below);
      below = undefined;
    }
    const shown = !question && (!watching() || Date.now() < controlsUntil);
    const r = shown && chosen?.isConnected && visible(chosen) && (page.card?.(chosen) ?? chosen).getBoundingClientRect();
    frame.style.opacity = r ? 1 : 0;
    if (r) Object.assign(frame.style, { left: `${r.x - 8}px`, top: `${r.y - 8}px`, width: `${r.width + 16}px`, height: `${r.height + 16}px`, boxSizing: "border-box" });
    // Nach einem Seitenwechsel steht die Auswahl wieder irgendwo Sinnvollem.
    if (r) {
      settled = now;
      heimspielStart.done();
    }
    if (shown && !r && !keys.isOpen && now > look && !page.loading?.()) {
      look = now + 700;
      const t = first(targets());
      // Die Kopfleiste ist oft vor dem Inhalt da: kurz warten, ob noch mehr kommt.
      if (t && !watching() && (t.r.top > 90 || t.e.matches("input") || now - settled > 4000)) choose(t.e);
    }
    requestAnimationFrame(draw);
  }
  /** Zuletzt gesehener Rahmen und wann wieder nach einem Platz dafür gesucht wird. */
  let settled = 0,
    look = 0;
  addEventListener("DOMContentLoaded", () => {
    frame = Object.assign(document.createElement("div"), { className: "heimspiel-rahmen" });
    document.documentElement.append(frame);
    requestAnimationFrame(draw);
  });
})();
