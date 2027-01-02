import { Focusable, GamepadButton, GamepadEvent, Router } from "@decky/ui";
import { CSSProperties, ReactNode, useEffect, useRef, useState } from "react";

import { bar, onUp, upward, useContent } from "./Bar";
import { Art, FOCUSED } from "./common";
import { mediaBase } from "./konsolen";
import { CSS } from "./styles";
import { BANDS, Band, Channel, OnAir, Song, peekRadio, playRadio, radioOnAir, radioStations, stopRadio, toggleChannelFavorite, useTv } from "./tv";

type Box = readonly [x0: number, y0: number, x1: number, y1: number];
/** Wo was im Bild liegt, in Anteilen; kommt aus tools/regal/radio.py. */
const RADIO: Box = [0.124432, 0.175833, 0.652652, 0.844167];
const DIAL: Box = [0.24767, 0.553, 0.54009, 0.65442];
const KEYS: Box = [0.199432, 0.66625, 0.587121, 0.719167];
const KNOB: Box = [0.548106, 0.55, 0.602083, 0.66875];
/** Die Grenzen zwischen den Tasten. */
const EDGES = [0.20173, 0.24037, 0.27868, 0.31699, 0.35529, 0.39359, 0.4319, 0.4702, 0.50851, 0.54682, 0.58503];

const place = ([x0, y0, x1, y1]: Box): CSSProperties => ({ left: `${100 * x0}%`, top: `${100 * y0}%`, width: `${100 * (x1 - x0)}%`, height: `${100 * (y1 - y0)}%` });

/** So viele Sender zeigt die Skala auf einmal; so viele bleiben neben dem Zeiger mindestens zu sehen. */
const SLOTS = 10;
const MARGIN = 1;
const JUMP = 10;
/** So viele Stellungen hat der Knopf im Bild, und so viele davon dreht er je Sender. */
const FRAMES = 90;
const FRAMES_PER_ROW = 10;
const TURN = 6;
const TURN_MS = 260;
/** Wer nur weiterdreht, schaltet nicht jeden Sender dazwischen ein. */
const TUNE_MS = 450;
const PEEK_MS = 900;
const ASK_MS = 3000;
const ASK_FIRST_MS = 500;
const NIGHT_MS = 90_000;

const ORDER = Object.keys(BANDS) as Band[];
/** Bleibt, wenn man die Seite verlässt: die Taste und je Taste der Sender. */
const memory: { band?: Band; at: Partial<Record<Band, string>> } = { at: {} };

/** Auf der Skala ist wenig Platz: Bei Senderfamilien zählt, was sie unterscheidet. */
const short = (name: string) => name.replace(/^(80s80s|RADIO BOB!|Sunshine Live|Radio TEDDY(?: TEDDY Cool -)?|Campusradio|105'5 Spreeradio) (?=\S)/, "").replace(/ \((?:aka )?.*\)$/, "");

interface Props {
  tabs: ReactNode;
  onLayout: () => void;
  onButtonDown: (e: GamepadEvent) => void;
}

/** Die Radiosender als altes Röhrenradio: links und rechts dreht am Knopf, hoch und runter drückt die Tasten. */
export function Radio({ tabs, onLayout, onButtonDown }: Props) {
  const { version } = useTv();
  const [base, setBase] = useState<string>();
  const [ready, setReady] = useState(false);
  const [, redraw] = useState(0);
  const [onAir, setOnAir] = useState<OnAir>();
  const [peeked, setPeeked] = useState<{ id: string; song: Song | null }>();
  const [night, setNight] = useState(false);
  const nav = useRef<any>(null);
  const knobs = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];

  const has = (b: Band) => radioStations(b).length > 0;
  memory.band ??= has("favoriten") ? "favoriten" : "pop";
  const band = memory.band;
  const stations = radioStations(band);
  const at = Math.max(
    0,
    stations.findIndex((c) => c.id === memory.at[band]),
  );
  const station: Channel | undefined = stations[at];

  useEffect(() => void mediaBase().then((b) => setBase(`${b}/regal`)), []);
  useEffect(() => {
    if (bar.held) return;
    const timers = [0, 40, 160].map((ms) => window.setTimeout(() => nav.current?.TakeFocus?.(), ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);
  useContent(() => nav.current?.TakeFocus?.());

  /** Läuft das Radio, und was soll es gerade spielen? */
  const wanted = useRef<string | undefined>(undefined);
  const switchOff = () => {
    wanted.current = undefined;
    setOnAir(undefined);
    stopRadio();
  };
  const tune = (id: string) => {
    wanted.current = id;
    setOnAir({ id });
    playRadio(id).then(
      (x) => wanted.current === id && setOnAir(x),
      (e) => {
        console.error("[heimspiel] Radio", e);
        if (wanted.current === id) setOnAir({ id, error: true });
      },
    );
  };
  const on = !!onAir;
  useEffect(() => () => void (wanted.current && stopRadio()), []);

  // Am laufenden Radio zu drehen stellt den nächsten Sender ein.
  useEffect(() => {
    if (!on || !station || station.id === wanted.current) return;
    const timer = window.setTimeout(() => tune(station.id), TUNE_MS);
    return () => window.clearTimeout(timer);
  }, [on, station?.id]);
  useEffect(() => {
    if (!on) return;
    let timer = 0;
    let alive = true;
    const ask = async () => {
      // Ein Spiel oder Film, der woanders gestartet wurde, soll nicht dagegen anspielen müssen.
      if (Router.MainRunningApp) return switchOff();
      const id = wanted.current;
      const now = await radioOnAir().catch(() => undefined);
      if (!alive) return;
      if (now?.id && now.id === wanted.current) setOnAir(now);
      // Nach dem Ruhezustand hat sich das Radio selbst abgeschaltet.
      else if (now && !now.id && id === wanted.current) return switchOff();
      timer = window.setTimeout(ask, now?.ready ? ASK_MS : ASK_FIRST_MS);
    };
    timer = window.setTimeout(ask, ASK_FIRST_MS);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [on, onAir?.id]);
  // Bei ausgeschaltetem Radio steht trotzdem da, was dort läuft.
  useEffect(() => {
    if (on || !station) return;
    let alive = true;
    const timer = window.setTimeout(
      () =>
        peekRadio(station.id).then(
          (song) => alive && setPeeked({ id: station.id, song }),
          () => undefined,
        ),
      PEEK_MS,
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [on, station?.id]);

  const nightTimer = useRef(0);
  const wake = () => {
    window.clearTimeout(nightTimer.current);
    setNight(false);
    nightTimer.current = window.setTimeout(() => setNight(true), NIGHT_MS);
  };
  useEffect(() => {
    wake();
    return () => window.clearTimeout(nightTimer.current);
  }, []);

  const phase = useRef({ now: 0, from: 0, to: 0, since: 0, frame: 0 });
  const twist = (by: number) => {
    const p = phase.current;
    const view = knobs[0].current?.ownerDocument.defaultView;
    if (!view) return;
    Object.assign(p, { from: p.now, to: p.to + by * TURN, since: view.performance.now() });
    if (p.frame) return;
    const draw = (t: number) => {
      const k = Math.min(1, (t - p.since) / TURN_MS);
      p.now = p.from + (p.to - p.from) * (1 - (1 - k) ** 3);
      const step = ((Math.round(p.now) % FRAMES) + FRAMES) % FRAMES;
      for (const k2 of knobs) if (k2.current) k2.current.style.backgroundPosition = `${(100 * (step % FRAMES_PER_ROW)) / (FRAMES_PER_ROW - 1)}% ${(100 * Math.floor(step / FRAMES_PER_ROW)) / (FRAMES / FRAMES_PER_ROW - 1)}%`;
      p.frame = k < 1 ? view.requestAnimationFrame(draw) : 0;
    };
    p.frame = view.requestAnimationFrame(draw);
  };
  useEffect(
    () => () => {
      if (phase.current.frame) knobs[0].current?.ownerDocument.defaultView?.cancelAnimationFrame(phase.current.frame);
    },
    [],
  );

  const turn = (by: number) => {
    // Immer frisch, auch wenn Tastendrücke schneller kommen, als gezeichnet wird.
    const all = radioStations(memory.band!);
    const from = Math.max(
      0,
      all.findIndex((c) => c.id === memory.at[memory.band!]),
    );
    const next = Math.max(0, Math.min(all.length - 1, from + by));
    if (next === from) return;
    memory.at[memory.band!] = all[next].id;
    twist(Math.sign(by) * Math.min(3, Math.abs(by)));
    redraw((n) => n + 1);
  };
  /** Die nächste Taste, unter der es Sender gibt; meldet, ob es eine gab. */
  const press = (by: number): boolean => {
    let i = ORDER.indexOf(memory.band!) + by;
    while (ORDER[i] && !has(ORDER[i])) i += by;
    if (!ORDER[i]) return false;
    memory.band = ORDER[i];
    redraw((n) => n + 1);
    return true;
  };
  const onDirection = (e: GamepadEvent) => {
    wake();
    const button = e.detail?.button;
    if (button === GamepadButton.DIR_LEFT) turn(-1);
    else if (button === GamepadButton.DIR_RIGHT) turn(1);
    else if (button === GamepadButton.DIR_DOWN) press(1);
    else if (button === GamepadButton.DIR_UP) {
      if (!press(-1)) return onUp(e);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const buttonDown = (e: GamepadEvent) => {
    wake();
    const button = e.detail?.button;
    if (button === GamepadButton.TRIGGER_LEFT) turn(-JUMP);
    else if (button === GamepadButton.TRIGGER_RIGHT) turn(JUMP);
    else onButtonDown(e);
  };

  const first = useRef({ band, n: 0 });
  if (first.current.band !== band) first.current = { band, n: at - (SLOTS >> 1) };
  first.current.n = Math.max(0, Math.min(Math.max(at - SLOTS + 1 + MARGIN, Math.min(first.current.n, at - MARGIN)), stations.length - SLOTS));
  // Wenige Sender stehen mittig auf der Skala.
  const shift = stations.length < SLOTS ? (stations.length - SLOTS) / 2 : first.current.n;
  const slot = 100 / SLOTS;
  const upper = at % 2 === 0;

  const mine = on && onAir!.id === station?.id ? onAir : undefined;
  const song = mine ? mine.song : !on && peeked?.id === station?.id ? peeked?.song : undefined;
  const lit = on ? "hs-lit" : "";
  const press0 = ORDER.indexOf(band);
  const key: Box = [EDGES[press0], KEYS[1], EDGES[press0 + 1], KEYS[3]];
  const keyArt = (name: string, more = "") => (
    <img className={more} src={`${base}/radio-tasten-${name}.webp`} style={{ width: `${(100 * (KEYS[2] - KEYS[0])) / (key[2] - key[0])}%`, maxWidth: "none", left: `${(-100 * (key[0] - KEYS[0])) / (key[2] - key[0])}%` }} draggable={false} />
  );
  return (
    <div className="hs-root hs-radio">
      <style>{CSS}</style>
      <Focusable className="hs-content" flow-children="column" onButtonDown={buttonDown}>
        <Focusable
          className="hs-regal"
          focusClassName={FOCUSED}
          noFocusRing
          onActivate={() => station && (wake(), on ? switchOff() : tune(station.id))}
          onOKActionDescription={on ? "Ausschalten" : "Einschalten"}
          onGamepadDirection={onDirection}
          onGamepadFocus={() => void (bar.held = false)}
          {...upward}
          onSecondaryButton={() => station && (wake(), void toggleChannelFavorite(station.id, !station.favorite))}
          onSecondaryActionDescription={station?.favorite ? "Kein Favorit" : "Favorit"}
          onMenuButton={onLayout}
          onMenuActionDescription="Als Kacheln"
          {...({ navRef: nav } as any)}
        >
          {base && (
            <div className={`hs-rscene ${ready ? "hs-on" : ""} ${lit}`}>
              <img src={`${base}/radio-aus.webp`} onLoad={() => setReady(true)} draggable={false} />
              <div className="hs-rpart hs-rlit" style={place(RADIO)}>
                <img src={`${base}/radio-an.webp`} draggable={false} />
              </div>
              <div ref={knobs[0]} className="hs-rpart hs-rknob" style={{ ...place(KNOB), backgroundImage: `url(${base}/radio-knopf-aus.webp)` }} />
              <div ref={knobs[1]} className="hs-rpart hs-rknob hs-rlit" style={{ ...place(KNOB), backgroundImage: `url(${base}/radio-knopf-an.webp)` }} />
              <div className="hs-rpart" style={place(key)}>
                {keyArt("aus")}
                {keyArt("an", "hs-rlit")}
              </div>
              <div className="hs-rpart hs-rdial" style={place(DIAL)}>
                <div
                  className="hs-rstrip"
                  key={band}
                  style={
                    {
                      width: `${slot * Math.max(SLOTS, stations.length)}%`,
                      transform: `translateX(${(-100 * Math.max(0, shift)) / Math.max(SLOTS, stations.length)}%)`,
                      "--hs-slot": `calc(22 * var(--hs-u) * ${(DIAL[2] - DIAL[0]) / SLOTS})`,
                    } as CSSProperties
                  }
                >
                  {stations.map((c, i) => (
                    <div key={c.id} className={`hs-rname ${i === at ? "hs-on" : ""}`} style={{ left: `calc(var(--hs-slot) * ${i + 0.5 - Math.min(0, shift)})`, top: i % 2 ? "79%" : "21%" }}>
                      {short(c.name)}
                    </div>
                  ))}
                </div>
                {station && (
                  <div style={{ position: "absolute", inset: 0, transform: `translateX(${slot * (at - shift + 0.5)}%)`, transition: "transform 260ms cubic-bezier(0.3, 0.8, 0.3, 1)" }}>
                    <i className="hs-rneedle" style={upper ? { top: "36%", bottom: "4%" } : { top: "4%", bottom: "36%" }} />
                  </div>
                )}
              </div>
            </div>
          )}
          {station ? (
            <div className="hs-rinfo">
              <div className="hs-rhead">
                <div className="hs-rlogo">
                  <Art key={station.id} urls={station.logo ? [station.logo] : []} fallback={<>{station.name.slice(0, 1)}</>} />
                </div>
                <div>
                  <b>
                    {station.favorite && "★ "}
                    {station.name}
                  </b>
                  <span>
                    {BANDS[band]}
                    {"  ·  "}
                    {at + 1} von {stations.length}
                  </span>
                </div>
              </div>
              {song && (
                <div className="hs-rsong" key={`${song.artist}${song.title}`}>
                  <Art urls={song.cover ? [song.cover] : []} className="hs-rcover" fallback={<i className="hs-rcover hs-rvinyl" />} />
                  <div>
                    <small>{song.artist ? "● Läuft gerade" : "● Im Programm"}</small>
                    <b>{song.title}</b>
                    {song.artist && <span>{song.artist}</span>}
                  </div>
                </div>
              )}
              <div className={`hs-rgo ${on ? "" : "hs-main"}`}>{!on ? "Einschalten" : mine?.error ? "Sender antwortet nicht" : mine?.ready ? "Läuft  ·  A schaltet aus" : "Stellt ein …"}</div>
            </div>
          ) : (
            <div className="hs-empty hs-pulse">{version ? "Sender werden geladen …" : ""}</div>
          )}
          <div className="hs-rtop" />
          <div className="hs-rfoot" />
        </Focusable>
        {tabs}
      </Focusable>
      <div className={`hs-rnight ${night && on ? "hs-on" : ""}`} />
    </div>
  );
}
