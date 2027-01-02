import { Focusable, GamepadButton, GamepadEvent } from "@decky/ui";
import { CSSProperties, ReactNode, useEffect, useReducer, useRef, useState } from "react";

import { bar, onUp, upward, useContent } from "./Bar";
import { Art, FOCUSED, Glow } from "./common";
import { CSS } from "./styles";
import { Channel, GENRES, Programme, TvSub, grade, guidePlace, hhmm, playChannel, programmeOf, readGuide, toggleChannelFavorite, tvChannels, tvGroups, useTv } from "./tv";
import type { Sort } from "./steam";

const SLOT = 1800;
/** Die gewählte Zeile in der Mitte ist groß, die anderen sind schmal. */
const ROWS = 7;
const MIDDLE = 3;
/** So breit ist die gewählte Sendung mindestens, in Bildschirmhöhen. */
const WIDE = 0.48;
/** So viele Zeilen darüber und darunter sind schon geladen, bevor man hinkommt. */
const AHEAD = 16;
const REFRESH_MS = 20000;
const HERO_DELAY_MS = 150;

const floor = (t: number) => Math.floor(t / SLOT) * SLOT;
const seconds = () => Math.floor(Date.now() / 1000);
/** Linker Rand, solange man nicht vorblättert: Die Uhrzeit steht nie ganz außen. */
const begin = (now: number) => floor(now - 600);

interface Cell {
  start: number;
  stop: number;
  show?: Programme;
}
/** Lückenlos von `from` bis `to`: Sendungen und dazwischen, wovon niemand etwas weiß. */
function cellsOf(shows: Programme[], from: number, to: number): Cell[] {
  const out: Cell[] = [];
  let at = from;
  for (const p of shows) {
    if (p.stop <= at || p.start >= to) continue;
    if (p.start > at) out.push({ start: at, stop: p.start });
    out.push({ start: p.start, stop: p.stop, show: p });
    at = p.stop;
  }
  if (at < to) out.push({ start: at, stop: to });
  return out;
}

/** Heute 20:15, nach 23 Uhr morgen. */
function prime(): number {
  const d = new Date();
  if (d.getHours() >= 23) d.setDate(d.getDate() + 1);
  return Math.floor(d.setHours(20, 15, 0, 0) / 1000);
}
const remaining = (seconds: number) => {
  const m = Math.max(1, Math.round(seconds / 60));
  return m < 60 ? `noch ${m} Min.` : `noch ${Math.floor(m / 60)} Std.${m % 60 ? ` ${m % 60} Min.` : ""}`;
};
const day = (t: number) => (new Date(t * 1000).toDateString() === new Date().toDateString() ? "Heute" : new Date(t * 1000).toLocaleDateString("de-DE", { weekday: "long" }));

interface Props {
  sub: TvSub;
  sort: Sort;
  tabs: ReactNode;
  loading: boolean;
  onLayout: () => void;
  onButtonDown: (e: GamepadEvent) => void;
}

/** Programmübersicht: Sender untereinander, die Zeit nach rechts. Ein einziger Fokus, das Steuerkreuz bewegt die Auswahl darin. */
export function Guide({ sub, sort, tabs, loading, onLayout, onButtonDown }: Props) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const { version } = useTv();
  const nav = useRef<any>(null);
  const grid = useRef<HTMLDivElement>(null);
  const channels = tvChannels(sub, sort);
  const now = seconds();
  const span = window.innerWidth / window.innerHeight > 2 ? 8 * SLOT : 6 * SLOT;

  const row = Math.max(
    0,
    channels.findIndex((c) => c.id === guidePlace.id),
  );
  const channel: Channel | undefined = channels[row];
  // Ohne gewählte Zeit wandert die Auswahl mit der Uhr mit.
  const at = Math.max(now, guidePlace.at ?? now);
  const from = Math.max(begin(now), guidePlace.from ?? 0);
  const to = from + span;
  const first = Math.max(0, Math.min(row - MIDDLE, channels.length - ROWS));
  // Je eine Zeile darüber und darunter steht schon unsichtbar bereit und gleitet dann herein.
  const top = Math.max(0, first - 1);
  const shown = channels.slice(top, first + ROWS + 1);

  useEffect(() => {
    const timer = window.setInterval(redraw, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    void readGuide(channels.slice(Math.max(0, first - AHEAD), first + ROWS + AHEAD).map((c) => c.id)).then((news) => news && redraw());
  }, [first, sub, sort, version]);
  const ready = !!channel;
  useEffect(() => {
    if (!ready || bar.held) return;
    const timers = [0, 40, 160].map((ms) => window.setTimeout(() => nav.current?.TakeFocus?.(), ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [ready, sub]);

  useContent(() => nav.current?.TakeFocus?.());

  const cellAt = (c: Channel | undefined, t: number): Cell | undefined => c && cellsOf(programmeOf(c.id), Math.min(floor(now), t), t + SLOT).find((x) => x.start <= t && t < x.stop);
  const cell = cellAt(channel, at);

  /** Wählt eine Zeit und schiebt das Fenster so, dass sie zu sehen ist. */
  const goTime = (t: number) => {
    guidePlace.at = t <= seconds() ? undefined : t;
    const next = Math.max(t, seconds());
    if (next < from) guidePlace.from = floor(next);
    else if (next >= from + span - SLOT) guidePlace.from = floor(next) - SLOT;
    redraw();
  };
  // Tasten kommen schneller, als gezeichnet wird: Zeile und Zeit immer frisch aus `guidePlace`.
  const fresh = () => {
    const i = Math.max(
      0,
      channels.findIndex((c) => c.id === guidePlace.id),
    );
    const t = Math.max(seconds(), guidePlace.at ?? 0);
    return { i, t, cell: cellAt(channels[i], t) };
  };
  const goRow = (i: number) => {
    guidePlace.id = channels[Math.max(0, Math.min(channels.length - 1, i))]?.id;
    redraw();
  };
  const jump = (t: number) => {
    guidePlace.from = Math.max(begin(seconds()), floor(t));
    guidePlace.at = t <= seconds() ? undefined : t;
    redraw();
  };

  const onDirection = (e: GamepadEvent) => {
    const button = e.detail?.button;
    const here = fresh();
    if (button === GamepadButton.DIR_UP) {
      // Ganz oben geht es weiter zu den Reitern.
      if (here.i === 0) return onUp(e);
      goRow(here.i - 1);
    } else if (button === GamepadButton.DIR_DOWN) goRow(here.i + 1);
    else if (button === GamepadButton.DIR_RIGHT) {
      const end = programmeOf(channels[here.i]?.id).slice(-1)[0]?.stop ?? 0;
      const next = here.cell?.show ? here.cell.stop : floor(here.t) + SLOT;
      if (next < Math.max(end, seconds() + SLOT)) goTime(next);
    } else if (button === GamepadButton.DIR_LEFT) {
      const start = here.cell?.show ? here.cell.start : floor(here.t);
      if (start > seconds()) goTime(cellAt(channels[here.i], start - 1)?.start ?? start - SLOT);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const groups = tvGroups(sub, sort);
  const groupAt = (i: number) => groups.reduce((at, g, n) => (g.row <= i ? n : at), 0);
  /** Zum nächsten Buchstaben; ohne Alphabet eine Seite weiter. */
  const leap = (dir: number) => {
    const { i } = fresh();
    goRow(groups.length ? groups[(groupAt(i) + dir + groups.length) % groups.length].row : i + dir * ROWS);
  };
  const buttonDown = (e: GamepadEvent) => {
    const button = e.detail?.button;
    if (button === GamepadButton.TRIGGER_RIGHT) leap(1);
    else if (button === GamepadButton.TRIGGER_LEFT) leap(-1);
    else onButtonDown(e);
  };

  const show = cell?.show;
  const running = !!show && show.start <= now && now < show.stop;
  const evening = guidePlace.at !== undefined && from <= prime() && prime() < to;
  // Bilder erst, wenn man stehen bleibt: Beim schnellen Blättern kämen sonst Dutzende auf einmal.
  const [hero, setHero] = useState<string>();
  const [rest, setRest] = useState<string>();
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setHero(show?.icon);
      setRest(channel?.id);
    }, HERO_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [show?.icon, channel?.id]);
  // Die gewählte Sendung ist immer breit genug zum Lesen, auch wenn sie nur kurz dauert; ihre Nachbarn weichen.
  // `window` ist hier Steams unsichtbares Hauptfenster; die Maße stehen nur im Fenster der Zeile selbst.
  const view = grid.current?.ownerDocument.defaultView;
  const wide = view ? (WIDE * view.innerHeight) / grid.current!.clientWidth : 0.36;
  const part = (t: number) => (Math.max(from, Math.min(to, t)) - from) / span;
  const pick = cell && (([a, b]) => ({ a: Math.max(0, Math.min(a, 1 - wide)), b: Math.max(b, Math.min(1, a + wide)) }))([part(cell.start), part(cell.stop)] as const);
  const left = (t: number) => `${(100 * (Math.max(t, from) - from)) / span}%`;

  return (
    <div className="hs-root hs-tvguide">
      <style>{CSS}</style>
      <div className="hs-back">
        {hero && <Glow key={`glow-${hero}`} url={hero} />}
        {hero && (
          <div className="hs-hero" key={hero}>
            <Art urls={[hero]} />
          </div>
        )}
        <div className="hs-shade" />
      </div>
      <Focusable className="hs-content" flow-children="column" onButtonDown={buttonDown} actionDescriptionMap={{ [GamepadButton.SELECT]: "Bereich wechseln", [GamepadButton.TRIGGER_RIGHT]: groups.length ? "Buchstabe" : "Blättern" }}>
        {tabs}
        {!channel && <div className={`hs-empty ${loading ? "hs-pulse" : ""}`}>{loading ? "Sender werden geladen …" : "Hier ist noch nichts."}</div>}
        {groups.length > 0 && (
          <div className="hs-abc">
            <span className="hs-key">L2</span>
            {groups.map((g, n) => (
              <span key={g.id} className={n === groupAt(row) ? "hs-on" : ""}>
                {g.id}
              </span>
            ))}
            <span className="hs-key">R2</span>
          </div>
        )}
        {channel && (
          <div className="hs-info">
            {(show?.genre || show?.rating) && (
              <div className="hs-epgtags">
                {show.genre && (
                  <span style={{ color: GENRES[show.genre][1] }}>
                    <i />
                    {GENRES[show.genre][0]}
                  </span>
                )}
                {show.rating && (
                  <span className="hs-grade">
                    ★ {grade(show.rating)} <small>IMDb</small>
                  </span>
                )}
              </div>
            )}
            <div className="hs-title">{show?.title ?? channel.name}</div>
            <div className="hs-meta">
              {[channel.name, show?.year, show && `${running ? "" : `${day(show.start)}, `}${hhmm(show.start)} – ${hhmm(show.stop)}`].filter(Boolean).join("  ·  ")}
              {running && (
                <b>
                  {"  ·  "}
                  {remaining(show!.stop - now)}
                </b>
              )}
            </div>
            <div className="hs-text">{show ? show.desc : "Für diesen Sender gibt es kein Programm."}</div>
          </div>
        )}
        {channel && (
          <Focusable
            className="hs-epg"
            focusClassName={FOCUSED}
            noFocusRing
            onActivate={() =>
              void playChannel(
                channel,
                channels.map((c) => c.id),
                true,
              )
            }
            onOKActionDescription={running || !show ? "Einschalten" : "Sender einschalten"}
            onSecondaryButton={() => void toggleChannelFavorite(channel.id, !channel.favorite)}
            onSecondaryActionDescription={channel.favorite ? "Kein Favorit" : "Favorit"}
            onOptionsButton={() => jump(evening ? 0 : prime())}
            onOptionsActionDescription={evening ? "Jetzt" : "20:15"}
            onMenuButton={onLayout}
            onMenuActionDescription="Als Kacheln"
            onGamepadDirection={onDirection}
            onGamepadFocus={() => void (bar.held = false)}
            {...upward}
            {...({ navRef: nav } as any)}
          >
            <div className="hs-epgtimes">
              <b>{day(from)}</b>
              <div>
                {Array.from({ length: span / SLOT }, (_, i) => from + i * SLOT)
                  .filter((t) => Math.abs(t + 300 - now) > 660)
                  .map((t) => (
                    <span key={t} style={{ left: left(t) }}>
                      {hhmm(t)}
                    </span>
                  ))}
              </div>
            </div>
            <div className="hs-epgrows">
              {shown.map((c, i) => {
                const n = top + i;
                const big = n === row;
                return (
                  <div
                    key={c.id}
                    className={`hs-epgrow ${big ? "hs-on" : ""} ${n < first || n >= first + ROWS ? "hs-out" : ""}`}
                    style={{ "--hs-tile": c.color, transform: `translateY(calc(${n - first} * var(--hs-epgrow) + ${n > row ? "var(--hs-epgmore)" : "0vh"}))` } as CSSProperties}
                  >
                    <div className="hs-epgch" onClick={() => goRow(n)}>
                      <i>
                        <Art urls={c.logo ? [c.logo] : []} fallback={c.name.slice(0, 3)} />
                      </i>
                      <span>
                        {c.favorite && "★ "}
                        {c.name}
                      </span>
                    </div>
                    <div className="hs-epgline" ref={big ? grid : undefined}>
                      {cellsOf(programmeOf(c.id), from, to).map((x) => {
                        const on = big && x.start <= at && at < x.stop;
                        const live = x.start <= now && now < x.stop;
                        const p = x.show;
                        let [a, b] = [part(x.start), part(x.stop)];
                        if (on) ({ a, b } = pick!);
                        else if (big && pick) [a, b] = x.start < at ? [a, Math.min(b, pick.a)] : [Math.max(a, pick.b), b];
                        const width = b - a;
                        if (width <= 0) return null;
                        return (
                          <div
                            key={x.start}
                            className={`hs-epgcell ${on ? "hs-on" : ""} ${x.show ? "" : "hs-none"} ${live ? "hs-now" : ""}`}
                            style={{ left: `${100 * a}%`, width: `${100 * width}%`, "--hs-genre": p?.genre ? GENRES[p.genre][1] : "#ffffff40" } as CSSProperties}
                            onClick={(e) => (e.stopPropagation(), goRow(n), goTime(Math.max(x.start, from)))}
                          >
                            <div>
                              {big && rest === c.id && p?.icon && (on || width > 0.12) && (
                                <i className="hs-epgpic">
                                  <Art urls={[p.icon]} />
                                </i>
                              )}
                              {p && (on || width > 0.025) && (
                                <p>
                                  <b>{p.title}</b>
                                  {big && (on || width > 0.07) && (
                                    <small>
                                      {hhmm(p.start)}
                                      {p.rating && (
                                        <em>
                                          {"  ·  "}★ {grade(p.rating)}
                                        </em>
                                      )}
                                      {live && (on || width > 0.2) && `  ·  ${remaining(p.stop - now)}`}
                                    </small>
                                  )}
                                </p>
                              )}
                              {!big && p?.rating && width > 0.2 && <em>★ {grade(p.rating)}</em>}
                              {big && live && p && <u style={{ width: `${(100 * (now - p.start)) / (p.stop - p.start)}%` }} />}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            {from <= now && (
              <div className="hs-epgnow">
                <i style={{ left: left(now) }}>
                  <b>{hhmm(now)}</b>
                </i>
              </div>
            )}
          </Focusable>
        )}
      </Focusable>
    </div>
  );
}
