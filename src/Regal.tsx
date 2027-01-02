import { Focusable, GamepadButton, GamepadEvent } from "@decky/ui";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { IconType } from "react-icons";
import { FaEllipsisH, FaInfoCircle } from "react-icons/fa";

import { bar, onUp, upward, useContent } from "./Bar";
import { Art, FOCUSED } from "./common";
import { type Media, Ratings, TrailerVideo } from "./GamePage";
import type { Info } from "./info";
import type { Jump } from "./Items";
import { type Rating, useFilme } from "./filme";
import { Knoepfe } from "./Knoepfe";
import { insideOf } from "./innen";
import { mediaBase, useKonsolen } from "./konsolen";
import { useMusic } from "./musik";
import { DOCK_MS, playerOf } from "./regal/shape";
import type { Held, Item, Line, Regal as Engine, Setup } from "./regal/types";
import { Screen, infoFor } from "./Side";
import { App, coverUrls, heroUrls, isPlayable, openDetails, play, shelfOf, statusText } from "./steam";

/** So lange bleibt das Regal nach dem Verlassen geladen; danach gehört der Speicher der Grafikkarte wieder dem Spiel. */
const KEEP_MS = 20_000;
const FADE_MS = 180;
/** So lange läuft die Scheibe an, bevor es losgeht. */
const SPIN_MS = 800;

/** Was in einer Hülle steckt, mit einem Bild für die Rückwand. */
export interface Inside {
  backdrop: string[];
  music?: () => Promise<string>;
  list: Inner[];
  /** Womit es anfängt, etwa die Staffel, in der man steckt. */
  at?: number;
  /** Angaben, die nachkommen; danach wird neu gezeichnet. */
  loading?: Promise<unknown>;
}
/** `starts`: Danach läuft etwas, die Scheibe dreht sich schon einmal. `look` zeigt Trailer oder Bild groß, `opens` die übrigen Knöpfe. */
export interface Knopf {
  label: string;
  /** Steht statt des Textes da, wenn es eng wird. */
  icon?: IconType;
  starts?: boolean;
  // biome-ignore lint/suspicious/noConfusingVoidType: `run` darf auch eine Funktion ohne Rückgabe sein
  run?: () => Promise<unknown> | void;
  look?: number;
  opens?: boolean;
}
/** Was neben der aufgeklappten Hülle steht: über eine Folge, einen Film oder ein Spiel. `screen`: was A auf dem Bild tut; `more` steckt hinter „Mehr“. */
export interface About {
  title: string;
  episode: string;
  seen?: boolean;
  toggleSeen?: () => void;
  status: string;
  text: string;
  pictures: string[];
  ratings: Rating[];
  info?: Info;
  media?: Media[];
  screen?: Knopf;
  buttons: Knopf[];
  more?: Knopf[];
}
/** Eine Hülle zum Aufklappen: eine Staffel, ein Film oder ein Spiel. Links wird gelesen: Ohne Folgen steht `text` im Heft oder mit `shots` auf der Rückseite der Schachtel, ohne Text ein großes Bild; darunter `facts`. */
export interface Inner {
  item: Omit<Item, "id" | "group">;
  title: string;
  label: string;
  lines: () => Line[];
  text?: () => string;
  facts?: () => [string, string][];
  shots?: () => string[];
  first: () => number;
  about: (i: number) => About;
  open: () => void;
}

/** So lange klappt die Hülle auf; danach fällt ein kurzer Haken nicht auf. */
const BEHIND_MS = 1500;
/** Das Bild über den Knöpfen ist gewählt. */
const SCREEN = -1;
/** Die Knöpfe in einer Reihe. Steckte hinter „Mehr“ nur einer, steht er gleich da. Der letzte führt zur Detailseite, denn mit der Fernbedienung geht es nur so. */
const rowOf = ({ buttons, more = [] }: About, all: boolean, open: () => void): Knopf[] =>
  all ? more : [...buttons, ...(more.length > 1 ? [{ label: "Mehr", icon: FaEllipsisH, opens: true }] : more), { label: "Details", icon: FaInfoCircle, run: open }];

interface Running {
  view: Window;
  made: Promise<Engine>;
  ended: number;
  done?: Engine;
}
let engine: Running | undefined;
let report: (held?: Held) => void = () => undefined;
export function engineFor(view: Setup["view"]): Promise<Engine> {
  window.clearTimeout(engine?.ended);
  // Auch während eines Spiels kann die Grafik verloren gehen, da hört gerade keine Seite zu.
  if (engine && (engine.view !== view || engine.done?.lost)) stopRegal();
  if (!engine) {
    const load = async () => {
      const base = `${await mediaBase()}/regal`;
      const { createRegal } = (await import(`${base}/regal.js`)) as { createRegal: (s: Setup) => Promise<Engine> };
      return createRegal({ view, base, onHeld: (h) => report(h) });
    };
    const fresh: Running = { view, ended: 0, made: load() };
    fresh.made.then(
      (e) => (fresh.done = e),
      () => undefined,
    );
    engine = fresh;
  }
  return engine.made;
}
let lostAt = -Infinity;
/** Nach einem Verlust der Grafik, etwa wenn ein Treiber neu startet: ob sich ein neuer Aufbau lohnt. Zweimal kurz nacheinander heißt nein. */
export function again(): boolean {
  stopRegal();
  const since = performance.now() - lostAt;
  lostAt = performance.now();
  console.warn("[heimspiel] Regal: Grafik verloren");
  return since > 20_000;
}
export function stopRegal() {
  const old = engine;
  engine = undefined;
  window.clearTimeout(old?.ended);
  old?.made.then(
    (e) => e.dispose(),
    () => undefined,
  );
}
/** Ob das Regal mit Absicht abgebaut ist. */
export const isStopped = () => !engine;
/** Wohin gemeldet wird, wo die gewählte steht. */
export const listen = (to: (held: Held | undefined) => void) => void (report = to);
/** Beim Verlassen einer Seite. Steam baut die nächste auf, bevor diese weg ist; was die schon übernommen hat, bleibt ihr. */
export function release(from: (held: Held | undefined) => void, host: Element, canvas?: HTMLCanvasElement) {
  if (canvas?.parentElement === host) canvas.remove();
  if (report !== from) return;
  report = () => undefined;
  if (engine) engine.ended = window.setTimeout(stopRegal, KEEP_MS);
}

/** Wo man zuletzt in eine Serie hineingesehen hat; bleibt erhalten, wenn man von ihrer Seite zurückkommt. */
const place: {
  appid?: number;
  at: number;
  /** Gewählte Folge, wenn die Hülle aufgeklappt ist. */
  episode?: number;
} = { at: 0 };

/** Man ist durch die Vitrine in das Regal einer Konsole gefahren, `moving` bis die neue Seite steht. */
export const way = { inside: false, moving: false };

interface Props {
  apps: App[];
  start?: number;
  jump?: Jump;
  groupOf: (a: App) => string;
  onPick: (appid: number) => void;
  onSort?: () => void;
  sortLabel?: string;
  onLayout?: () => void;
  layoutLabel?: string;
  /** Das Regal ließ sich nicht aufbauen. */
  onFail: () => void;
  passive?: boolean;
  home?: boolean;
  /** Ein einzelnes Brett aus der Nähe. */
  board?: boolean;
  /** Hoch und runter, wenn es dort im Regal nicht weitergeht; `true`, wenn es ein Brett weiter ging. */
  onBoard?: (dir: number) => boolean;
}

interface Card {
  title: string;
  status: string;
  progress?: number;
  text?: string;
  info?: Info;
}

/** Ein Schrank voller Hüllen. Er hat als Ganzes den Fokus; welche Hülle gewählt ist, weiß nur er. */
export function Regal({ apps, start, jump, groupOf, onPick, onSort, sortLabel, onLayout, layoutLabel, onFail, passive, home, board, onBoard }: Props) {
  const nav = useRef<any>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [regal, setRegal] = useState<Engine>();
  const shownFor = useRef("");
  const [round, setRound] = useState(0);
  const [inner, setInner] = useState<Inside & { appid: number }>();
  const [episode, setEpisode] = useState<number>();
  const [playing, setPlaying] = useState(false);
  /** Gewählter Knopf neben der Hülle; ohne ihn ist man im Heft. */
  const [button, setButton] = useState<number>();
  /** Statt der wichtigsten Knöpfe stehen die übrigen da. */
  const [more, setMore] = useState(false);
  /** Trailer oder Bild, das gerade den Bildschirm füllt. */
  const [big, setBig] = useState<number>();
  const [fresh, setFresh] = useState(0);
  /** Aus der Vitrine geht es ohne Pause weiter. */
  const [arriving] = useState(() => !home && way.moving && !isStopped());
  const [hidden, setHidden] = useState(!arriving);
  /** `in`: alle Hüllen stecken, die gewählte ist nur angekippt. `taken`: mit A herausgeholt. */
  const [grip, setGrip] = useState<"in" | "taken">("in");
  const [held, setHeld] = useState<Held>();
  const [text, setText] = useState<{ appid: number; info: Info }>();
  /** Immer aktuell, auch wenn Tastendrücke schneller kommen, als gezeichnet wird. */
  const at = useRef(
    Math.max(
      0,
      apps.findIndex((a) => a.appid === start),
    ),
  );
  const now = useRef({ apps, inner, episode, button, big, more });
  now.current = { apps, inner, episode, button, big, more };

  useLayoutEffect(() => {
    const host = stage.current;
    const view = host?.ownerDocument.defaultView as Setup["view"] | null;
    if (!host || !view) return;
    let made: Engine | undefined;
    let alive = true;
    listen(setHeld);
    engineFor(view).then(
      (e) => {
        if (!alive) return;
        made = e;
        e.canvas.addEventListener("webglcontextlost", lost);
        host.prepend(e.canvas);
        setRegal(e);
      },
      (e) => {
        console.error("[heimspiel] Regal", e);
        stopRegal();
        if (alive) onFail();
      },
    );
    const resize = () => made?.resize();
    const lost = () => {
      if (!alive || isStopped()) return;
      if (!again()) return onFail();
      shownFor.current = "";
      setRegal(undefined);
      setRound((n) => n + 1);
    };
    view.addEventListener("resize", resize);
    return () => {
      alive = false;
      view.removeEventListener("resize", resize);
      made?.canvas.removeEventListener("webglcontextlost", lost);
      release(setHeld, host, made?.canvas);
    };
  }, [round]);

  // Zurück von der Seite einer Serie: wieder dort hineinsehen, wo man war.
  useEffect(() => {
    const app = apps[at.current];
    if (place.appid !== undefined && app?.appid === place.appid) void look(app, place.at, place.episode);
    else place.appid = undefined;
  }, []);

  const ids = apps.map((a) => a.appid).join();
  const wall = () => (board ? { backdrop: (i: number) => (apps[i] ? heroUrls(apps[i]) : []), board } : undefined);
  const filling = useRef(0);
  useEffect(() => {
    if (!regal || !apps.length) return;
    const key = inner ? `innen ${inner.appid}` : ids;
    if (key === shownFor.current) return;
    const first = !shownFor.current;
    shownFor.current = key;
    const items = inner ? inner.list.map((x, id): Item => ({ ...x.item, id, group: "" })) : apps.map(itemOf);
    const on = inner ? place.at : at.current;
    const stage = inner ? { backdrop: () => inner.backdrop } : wall();
    const inside = !home && way.inside;
    if (!first && !inner) regal.behind(items, on, stage);
    if (!first && regal.carries(items, on, !!inner)) {
      window.clearTimeout(filling.current);
      setHidden(false);
      return regal.show(items, on, { stage, carry: inner ? "in" : "back" });
    }
    const fill = () => {
      setGrip(inner ? "taken" : "in");
      regal.show(items, on, { stage, inside });
      setHidden(false);
    };
    if (first && arriving) {
      way.moving = false;
      return fill();
    }
    setHidden(true);
    setHeld(undefined);
    filling.current = window.setTimeout(fill, first ? 0 : FADE_MS);
    return () => window.clearTimeout(filling.current);
  }, [regal, ids, inner]);
  // Nach einem Spiel geht es gleich in die offene Hülle; das Regal dahinter entsteht, sobald sie aufgeklappt ist.
  useEffect(() => {
    if (!regal || hidden || !inner) return;
    const timer = window.setTimeout(() => {
      regal.behind(apps.map(itemOf), at.current, wall());
      setGrip("taken");
    }, BEHIND_MS);
    return () => window.clearTimeout(timer);
  }, [regal, hidden, ids, inner]);
  // Das Heft in der aufgeklappten Hülle.
  const { version } = useFilme();
  useKonsolen();
  useEffect(() => {
    if (!regal || hidden || !inner) return;
    const s = inner.list[place.at];
    regal.unfold(episode === undefined ? undefined : { title: s.title, label: s.label, lines: s.lines(), text: s.text?.(), facts: s.facts?.(), pictures: s.shots?.(), at: episode, playing });
  }, [regal, hidden, inner, episode, playing, version, fresh]);
  const press = (i?: number) => {
    now.current.button = i;
    setButton(i);
  };
  const unroll = (on: boolean) => {
    now.current.more = on;
    setMore(on);
  };
  const show = (i?: number) => {
    now.current.big = i;
    setBig(i);
  };
  const turnTo = (i?: number) => {
    now.current.episode = place.episode = i;
    setEpisode(i);
    press(undefined);
    unroll(false);
    show(undefined);
  };
  const itemOf = (a: App, id: number): Item => {
    const covers = coverUrls(a);
    return { small: covers, large: covers, ...shelfOf(a)!, name: a.display_name, id, group: groupOf(a) };
  };

  const go = (i: number) => {
    const { apps, inner } = now.current;
    const next = Math.max(0, Math.min((inner?.list ?? apps).length - 1, i));
    if (inner) place.at = next;
    else {
      // Am Ende des Regals bleibt alles, wie es ist.
      if (next === at.current) return;
      setGrip("in");
      at.current = next;
      if (apps[next]) onPick(apps[next].appid);
    }
    regal?.choose(next);
  };
  // Neue Reihenfolge: Die Auswahl zieht mit.
  const lastIds = useRef(ids);
  if (lastIds.current !== ids) {
    lastIds.current = ids;
    at.current = Math.max(
      0,
      apps.findIndex((a) => a.appid === start),
    );
  }
  useEffect(() => {
    if (!jump) return;
    const i = apps.findIndex((a) => a.appid === jump.appid);
    if (inner) leave();
    if (i >= 0) {
      at.current = i;
      if (!inner) {
        setGrip("in");
        regal?.choose(i);
      }
    }
  }, [jump?.n]);

  useEffect(() => {
    if (passive || (home && bar.held)) return;
    const timers = [0, 40, 160].map((ms) => window.setTimeout(() => nav.current?.TakeFocus?.(), ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);
  useContent(() => nav.current?.TakeFocus?.());

  const look = async (app: App, from?: number, page?: number) => {
    const inside = await insideOf(app)?.().catch(() => undefined);
    if (!inside?.list.length) {
      place.appid = undefined;
      return openDetails(app);
    }
    place.appid = app.appid;
    place.at = Math.min(from ?? inside.at ?? 0, inside.list.length - 1);
    // Bei nur einer Hülle gibt es nichts auszusuchen.
    turnTo(page ?? (inside.list.length === 1 ? inside.list[0].first() : undefined));
    setInner({ appid: app.appid, ...inside });
    void inside.loading?.then(() => setFresh((n) => n + 1));
  };
  const leave = () => {
    place.appid = undefined;
    turnTo();
    setInner(undefined);
  };
  const launch = async (b?: Knopf) => {
    if (!b || playing) return;
    if (b.look !== undefined) return show(b.look);
    if (b.opens) {
      unroll(true);
      return press(0);
    }
    if (!b.starts) return void Promise.resolve(b.run?.()).then(() => setFresh((n) => n + 1));
    setPlaying(true);
    const player = playerOf(inner!.list[place.at].item);
    await new Promise((done) => window.setTimeout(done, player ? DOCK_MS[player] : SPIN_MS));
    try {
      await b.run?.();
      window.setTimeout(() => setPlaying(false), 5000);
    } catch (e) {
      console.error("[heimspiel] Start", e);
      setPlaying(false);
    }
  };
  const activate = () => {
    const app = apps[at.current];
    if (now.current.big !== undefined) show(undefined);
    else if (inner && episode === undefined) turnTo(inner.list[place.at].first());
    else if (inner) {
      const { episode, button, more } = now.current;
      const about = inner.list[place.at].about(episode!);
      void launch(button === SCREEN ? about.screen : rowOf(about, more, inner.list[place.at].open)[button ?? 0]);
    } else if (regal?.pull()) setGrip("taken");
    else if (app) void look(app);
  };
  const back = () => {
    regal?.push();
    setGrip("in");
  };

  const here = apps[at.current];
  /** Spiele lassen sich gleich starten, Filme und Serien nicht. */
  const startable = (a?: App) => !!a && !a.own?.direct && isPlayable(a);
  const second = () => {
    const app = apps[at.current];
    if (app?.own?.inside) openDetails(app);
    else if (startable(app)) play(app);
  };

  const onDirection = (e: GamepadEvent) => {
    const button = e.detail?.button;
    const { inner, episode, button: on, more } = now.current;
    if (inner && now.current.big !== undefined) {
      const by = button === GamepadButton.DIR_LEFT ? -1 : button === GamepadButton.DIR_RIGHT ? 1 : 0;
      const count = inner.list[place.at].about(0).media?.length ?? 0;
      if (by) show(Math.max(0, Math.min(count - 1, now.current.big + by)));
    } else if (inner && episode !== undefined) {
      const by = button === GamepadButton.DIR_UP ? -1 : button === GamepadButton.DIR_DOWN ? 1 : 0;
      const about = inner.list[place.at].about(episode);
      const count = rowOf(about, more, inner.list[place.at].open).length;
      // Ohne Folgen ist immer ein Knopf oder das Bild darüber gewählt.
      const solo = !inner.list[place.at].lines().length;
      const at = on ?? (solo ? 0 : undefined);
      if (at === SCREEN) {
        if (by > 0) press(0);
        else if (button === GamepadButton.DIR_LEFT && !solo) press(undefined);
      } else if (button === GamepadButton.DIR_RIGHT && count) press(Math.min(count - 1, (at ?? -1) + 1));
      else if (button === GamepadButton.DIR_LEFT && at !== undefined) {
        if (at) press(at - 1);
        else if (!solo) {
          unroll(false);
          press(undefined);
        }
      } else if (at !== undefined) {
        if (by < 0 && about.screen) press(SCREEN);
      } else if (by) turnTo(Math.max(0, Math.min(inner.list[place.at].lines().length - 1, episode + by)));
    } else if (button === GamepadButton.DIR_LEFT) go((inner ? place.at : at.current) - 1);
    else if (button === GamepadButton.DIR_RIGHT) go((inner ? place.at : at.current) + 1);
    else if (button === GamepadButton.DIR_UP || button === GamepadButton.DIR_DOWN) {
      const next = inner ? undefined : regal?.beside(at.current, button === GamepadButton.DIR_UP ? -1 : 1);
      if (next !== undefined) go(next);
      else if (!inner && onBoard?.(button === GamepadButton.DIR_UP ? -1 : 1)) void 0;
      else if (button === GamepadButton.DIR_UP && !inner && home) return onUp(e);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  // Die Beschreibung einer Karte steht oft nicht in der Liste und kommt nach.
  const app = held && !inner ? apps[held.id] : undefined;
  useEffect(() => {
    if (!app) return;
    let alive = true;
    infoFor(app).then(
      (i) => alive && i && setText({ appid: app.appid, info: i }),
      () => undefined,
    );
    return () => void (alive = false);
  }, [app?.appid]);
  const open = inner && episode !== undefined;
  const card: Card | undefined = app && {
    title: app.display_name,
    status: statusText(app),
    progress: app.own?.progress,
    text: app.own?.text ?? (text?.appid === app.appid ? text.info.text : undefined),
    info: text?.appid === app.appid ? text.info : undefined,
  };
  const width = stage.current?.clientWidth ?? 0;
  useMusic(open ? inner.music : undefined, playing);
  const about = open ? inner.list[place.at].about(episode) : undefined;
  const solo = open && !inner.list[place.at].lines().length;
  const chosen = button ?? (solo ? 0 : undefined);
  const row = about ? rowOf(about, more, inner!.list[place.at].open) : [];
  const picked = chosen === SCREEN ? about?.screen : row[chosen ?? 0];
  const fold = () => {
    const at = about!.buttons.length;
    unroll(false);
    press(at);
  };
  const seen = big === undefined ? undefined : about?.media?.[big];
  // Lieber rechts; der Kasten bleibt immer ganz im Bild.
  const right = held && width - held.right >= held.left * 0.8;
  const room = held && (right ? width - held.right : held.left);

  return (
    <Focusable
      className={`hs-regal ${inner ? "hs-inside" : ""}`}
      focusClassName={FOCUSED}
      noFocusRing
      onActivate={activate}
      onOKActionDescription={seen ? "Verkleinern" : open ? (picked?.label ?? "Abspielen") : inner ? "Aufklappen" : grip === "in" ? "Herausholen" : "Ansehen"}
      onSecondaryButton={about ? about.toggleSeen : inner ? () => inner.list[place.at].open() : second}
      onSecondaryActionDescription={about ? about.toggleSeen && (about.seen ? "Nicht gesehen" : "Gesehen") : inner ? "Seite der Staffel" : here?.own?.inside ? "Zur Detailseite" : startable(here) ? "Direkt starten" : undefined}
      onOptionsButton={inner ? undefined : onSort}
      onOptionsActionDescription={inner ? undefined : onSort && (sortLabel ?? "Sortieren")}
      onMenuButton={inner ? () => playing || inner.list[place.at].open() : onLayout}
      onMenuActionDescription={inner ? "Zur Detailseite" : layoutLabel}
      onGamepadDirection={onDirection}
      onGamepadFocus={() => void (bar.held = false)}
      {...(home ? upward : {})}
      {...(seen
        ? { onCancelButton: () => show(undefined), onCancelActionDescription: "Verkleinern" }
        : open && more
          ? { onCancelButton: fold, onCancelActionDescription: "Weniger" }
          : inner
            ? { onCancelButton: open && inner.list.length > 1 ? () => turnTo() : leave, onCancelActionDescription: open && inner.list.length > 1 ? "Zuklappen" : "Zurück ins Regal" }
            : grip === "taken"
              ? { onCancelButton: back, onCancelActionDescription: "Zurückstecken" }
              : {})}
      {...({ navRef: nav } as any)}
    >
      <div ref={stage} className={`hs-stage3d ${hidden ? "hs-gone" : ""}`} />
      {about && held && held.right > 0 && (
        <div className={`hs-rside ${inner!.list[place.at].item.case.card ? "hs-late" : ""}`} style={{ left: `calc(${held.right}px + 3vh)`, right: `max(3vh, ${held.left}px)` }}>
          <div className={`hs-rpic ${about.info?.square ? "hs-square" : ""} ${chosen === SCREEN ? FOCUSED : ""}`} onClick={() => void launch(about.screen)} key={about.info ? "info" : about.pictures[0]}>
            {about.info && (about.info.trailers.length || about.info.shots.length) && !seen && !playing ? <Screen info={about.info} /> : <Art urls={about.pictures} />}
            {about.screen?.run && (
              <b className="hs-rplay">
                {"▶  "}
                {about.screen.label}
              </b>
            )}
          </div>
          <div className="hs-title">{about.title}</div>
          {about.episode && <div className="hs-episode">{about.episode}</div>}
          <div className="hs-meta">{about.status}</div>
          {about.ratings.length > 0 && (
            <div className="hs-critics">
              {about.ratings.map((r) => (
                <div key={r.source}>
                  <b>
                    {r.value} <small>{r.of}</small>
                  </b>
                  <span>
                    <i style={{ background: r.color }} />
                    {r.source}
                  </span>
                  <em>{r.by}</em>
                </div>
              ))}
            </div>
          )}
          {about.info && <Ratings info={about.info} />}
          {!!about.info?.devices.length && (
            <div className="hs-ratings">
              {about.info.devices.map((d) => (
                <span key={d.name} className={`hs-${d.grade}`}>
                  <b>{d.verdict}</b>
                  {d.name}
                </span>
              ))}
            </div>
          )}
          {!solo && about.text && <div className="hs-text">{about.text}</div>}
          <Knoepfe row={row} chosen={chosen} main={!more} playing={playing} onPick={(b) => void launch(b)} />
        </div>
      )}
      {seen && (
        <div className={`hs-rbig ${seen.back ? "hs-whole" : ""}`} key={seen.url}>
          {seen.kind === "shot" ? <Art urls={[seen.url, seen.thumb]} /> : <TrailerVideo url={seen.url} direct={seen.kind === "video"} />}
        </div>
      )}
      {card && held && (
        <div className="hs-rcard" key={held.id} style={{ maxWidth: `calc(${room}px - 5vh)`, ...(right ? { left: `calc(${held.right}px + 2.5vh)` } : { right: `calc(${width - held.left}px + 2.5vh)` }) }}>
          <div className="hs-title">{card.title}</div>
          <div className="hs-meta">{card.status}</div>
          {card.progress !== undefined && (
            <div className="hs-bar">
              <i style={{ width: `${100 * card.progress}%` }} />
            </div>
          )}
          {card.info && <Ratings info={card.info} />}
          {card.text && <div className="hs-text">{card.text}</div>}
        </div>
      )}
    </Focusable>
  );
}
