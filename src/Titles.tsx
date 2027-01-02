import { Focusable, GamepadButton, GamepadEvent } from "@decky/ui";
import { ReactNode, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";

import { bar, onUp, upward, useContent } from "./Bar";
import { Art, FOCUSED } from "./common";
import { Title, TitleRow, aboutOf, curfew, dayOf, isMarked, isNew, kindWord, leaving, lengthOf, loadAbout, markable, namedPoster, numberOf, openTitle, restOf, setSeen, standOf, toggleMark, useRubriken, withAds } from "./rubriken";
import { picture } from "./mediathek";
import { CSS } from "./styles";

const STAGE_DELAY_MS = 140;
const ABOUT_DELAY_MS = 350;
/** Maße in vh, passend zu styles.ts: Breite einer Karte mit Abstand und Höhe einer Reihe. */
const SHAPES = { poster: { step: 21.4, line: 36 }, wide: { step: 38.2, line: 33.5 } };
const GAP = 2.2;
const PAD_VW = 3.4;

/** Wo man in welchem Bereich stand; bleibt erhalten, wenn man zurückkommt. */
const places: Record<string, { row?: string; cols: Record<string, number> }> = {};
export const forget = (area: string) => void delete places[area];

const clamp = (n: number, max: number) => Math.max(0, Math.min(max, n));
/** Poster nur, wo fast alle eines haben; Folgen und Nachrichten leben vom Standbild. */
const shapeOf = (r: TitleRow): keyof typeof SHAPES => (r.id !== "weiter" && r.id !== "neu" && r.titles.filter((t) => t.poster && !t.episode).length >= 0.6 * r.titles.length ? "poster" : "wide");

/** Ein großes Bild, das weich ins nächste übergeht. */
export function Backdrop({ url }: { url: string }) {
  const [shown, setShown] = useState<string[]>([]);
  useEffect(() => setShown((old) => (old[old.length - 1] === url ? old : [...(url ? old.slice(-1) : []), url])), [url]);
  return (
    <div className="hs-back">
      {shown.map((u) => (
        <div className="hs-backdrop" key={u}>
          {u && <Art urls={[u]} fallback={<div className="hs-nopic" />} />}
        </div>
      ))}
      <div className="hs-stshade" />
    </div>
  );
}

/** Titel, das Wichtigste in einer Zeile und zwei Sätze. */
export function Stage({ title: t, kicker, word = "Serie", children }: { title: Title; kicker?: string; word?: string; children?: ReactNode }) {
  const about = aboutOf(t);
  const hot = about?.blocked ? curfew(t) || "gerade gesperrt" : curfew(t) || leaving(t);
  const above = kicker ?? (t.showTitle && !t.title.includes(t.showTitle) ? t.showTitle : "");
  const facts = [
    t.line || (t.kind !== "series" ? "" : (t.seasons ?? 0) > 1 ? "Serie" : word),
    numberOf(t),
    t.seasons && t.seasons > 1 ? `${t.seasons} Staffeln` : "",
    lengthOf(t),
    t.fsk ? `ab ${t.fsk}` : "",
    isNew(t) ? dayOf(t) : "",
    t.sender,
    withAds(t) ? "mit Werbung" : "",
  ];
  return (
    <div className="hs-sttext">
      {above && <div className="hs-stkick">{above}</div>}
      <div className={`hs-title ${t.title.length > 42 ? "hs-long" : ""}`}>{t.title}</div>
      <div className="hs-stmeta">
        {facts.filter(Boolean).map((f, i) => (
          <span key={i}>{f}</span>
        ))}
        {hot && <b>{hot}</b>}
      </div>
      <div className="hs-text">{t.text || about?.text || ""}</div>
      {children}
    </div>
  );
}

/** Keine Sendung, nur ein Sammelname des Senders. */
const COLLECTION = /^sport.?dokus?$/i;

/** Unter dem Bild: bei Folgen die Sendung, sonst der Name. */
function Card({ title: t, poster, chosen, numbered }: { title: Title; poster: boolean; chosen: boolean; numbered?: boolean }) {
  const stand = standOf(t);
  const progress = stand && (stand.seen ? 1 : stand.position / stand.duration);
  const name = numbered ? `${t.episode && !/^(Teil|Folge) \d/.test(t.title) ? `${t.episode}. ` : ""}${t.title}` : t.episode && t.showTitle && !COLLECTION.test(t.showTitle) ? t.showTitle : t.title;
  const note = numbered ? [restOf(t), t.episode ? "" : dayOf(t)] : [numberOf(t), t.kind === "series" ? t.sender : restOf(t)];
  const hot = curfew(t) || leaving(t);
  const images = (poster ? [t.poster, t.tile] : [t.tile, t.picture]).map(picture).filter(Boolean);
  const bare = poster && !namedPoster(t);
  return (
    <div className={`hs-tcard ${poster ? "hs-tposter" : "hs-twide"} ${chosen ? "hs-chosen" : ""}`}>
      <div className="hs-timg">
        <Art urls={images} wait={<div className="hs-noart hs-wait">{name}</div>} fallback={<div className="hs-noart">{name}</div>} />
        {bare && images.length > 0 && <div className="hs-tname">{name}</div>}
        {isMarked(t.ref) && <div className="hs-tstar">★</div>}
        {!poster && !stand && isNew(t) && <div className="hs-tnew">NEU</div>}
        {progress !== undefined && (
          <div className="hs-bar hs-stand">
            <i style={{ width: `${100 * progress}%` }} />
          </div>
        )}
      </div>
      {!poster && <b>{name}</b>}
      <small className={hot ? "hs-hot" : ""}>{poster ? hot : hot || note.filter(Boolean).join("  ·  ")}</small>
    </div>
  );
}

interface Props {
  area: string;
  rows: TitleRow[];
  from: "home" | "series" | "search";
  /** Steht über den Reihen: die Leiste oder nichts. */
  tabs?: ReactNode;
  onButtonDown?: (e: GamepadEvent) => void;
  hints?: Record<number, string>;
  onSearch?: () => void;
  onLayout?: () => void;
  layoutLabel?: string;
  loading?: boolean;
  empty: string;
  /** Beim Suchen bleibt der Fokus im Suchfeld, bis man hinuntergeht. */
  quiet?: boolean;
}

/** Oben groß, was gewählt ist, darunter Reihen zum Stöbern. Ein einziger Fokus; das Steuerkreuz bewegt die Auswahl darin. */
export function Titles({ area, rows, from, tabs, onButtonDown, hints, onSearch, onLayout, layoutLabel, loading, empty, quiet }: Props) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useRubriken();
  const nav = useRef<any>(null);
  const place = (places[area] ??= { cols: {} });
  const root = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState(16 / 9);
  useLayoutEffect(() => {
    const view = root.current?.ownerDocument.defaultView;
    if (!view) return;
    const measure = () => setRatio(view.innerWidth / view.innerHeight);
    measure();
    view.addEventListener("resize", measure);
    return () => view.removeEventListener("resize", measure);
  }, []);

  // Tasten kommen schneller, als gezeichnet wird: immer frisch aus `place`.
  const rowAt = () =>
    Math.max(
      0,
      rows.findIndex((r) => r.id === place.row),
    );
  const colAt = (r: TitleRow) => clamp(place.cols[r.id] ?? 0, r.titles.length - 1);
  const fitsOf = (r: TitleRow) => Math.max(1, Math.floor((ratio * (100 - 2 * PAD_VW) + GAP) / SHAPES[shapeOf(r)].step));
  const at = rowAt();
  const row: TitleRow | undefined = rows[at];
  const title = row?.titles[colAt(row)];

  const ready = !!row;
  useEffect(() => {
    if (!ready || bar.held || quiet) return;
    const timers = [0, 40, 160].map((ms) => window.setTimeout(() => nav.current?.TakeFocus?.(), ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [ready, area, quiet]);
  useContent(() => nav.current?.TakeFocus?.());

  const [stage, setStage] = useState<Title | undefined>(title);
  useEffect(() => {
    if (!title) return;
    const show = window.setTimeout(() => setStage(title), STAGE_DELAY_MS);
    const ask = window.setTimeout(() => void loadAbout(title), ABOUT_DELAY_MS);
    return () => (window.clearTimeout(show), window.clearTimeout(ask));
  }, [title?.id]);

  const goCol = (r: TitleRow, col: number) => {
    place.row = r.id;
    place.cols[r.id] = clamp(col, r.titles.length - 1);
    redraw();
  };
  const goRow = (i: number) => {
    place.row = rows[clamp(i, rows.length - 1)]?.id;
    redraw();
  };
  const onDirection = (e: GamepadEvent) => {
    const button = e.detail?.button;
    const i = rowAt();
    const r = rows[i];
    if (!r) return button === GamepadButton.DIR_UP ? onUp(e) : undefined;
    if (button === GamepadButton.DIR_UP) {
      if (i === 0) return tabs ? onUp(e) : undefined;
      goRow(i - 1);
    } else if (button === GamepadButton.DIR_DOWN) goRow(i + 1);
    else if (button === GamepadButton.DIR_LEFT) goCol(r, colAt(r) - 1);
    else if (button === GamepadButton.DIR_RIGHT) goCol(r, colAt(r) + 1);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const buttonDown = (e: GamepadEvent) => {
    const button = e.detail?.button;
    const r = rows[rowAt()];
    const dir = button === GamepadButton.TRIGGER_LEFT ? -1 : button === GamepadButton.TRIGGER_RIGHT ? 1 : 0;
    if (dir && r) goCol(r, colAt(r) + dir * Math.max(1, fitsOf(r) - 1));
    else onButtonDown?.(e);
  };
  const chosen = () => {
    const r = rows[rowAt()];
    return r?.titles[colAt(r)];
  };
  const activate = () => {
    const t = chosen();
    if (t) openTitle(t, from);
  };
  // Aus „Weiterschauen“ will man eher etwas loswerden als es merken.
  const begun = row?.id === "weiter";
  const wanted = title && !begun ? markable(title, area) : undefined;
  const secondary = () => {
    const t = chosen();
    if (!t) return;
    if (begun) return void setSeen(t, true);
    const m = markable(t, area);
    if (m) void toggleMark(m);
  };

  let down = 0;
  for (const r of rows.slice(0, at)) down += SHAPES[shapeOf(r)].line;
  return (
    <div className="hs-root hs-titles" ref={root}>
      <style>{CSS}</style>
      <Backdrop url={stage ? picture(stage.picture || stage.tile) : ""} />
      <Focusable className="hs-content" flow-children="column" onButtonDown={buttonDown} actionDescriptionMap={{ ...hints, [GamepadButton.TRIGGER_RIGHT]: "Blättern" }}>
        {tabs}
        {!row && <div className={`hs-empty ${loading ? "hs-pulse" : ""}`}>{loading ? "Wird geladen …" : empty}</div>}
        {row && stage && <Stage title={stage} kicker={begun ? "Weiterschauen" : undefined} word={kindWord(area)} />}
        <Focusable
          className="hs-tstack"
          focusClassName={FOCUSED}
          noFocusRing
          onActivate={activate}
          onOKActionDescription={title?.kind === "series" ? "Folgen ansehen" : title && standOf(title) && !standOf(title)!.seen ? "Weiterschauen" : "Abspielen"}
          onSecondaryButton={begun || wanted ? secondary : undefined}
          onSecondaryActionDescription={begun ? "Gesehen" : wanted ? (isMarked(wanted.ref) ? "Nicht mehr merken" : "Merken") : undefined}
          onOptionsButton={onSearch}
          onOptionsActionDescription={onSearch && "Suche"}
          onMenuButton={onLayout}
          onMenuActionDescription={layoutLabel}
          onGamepadDirection={onDirection}
          onGamepadFocus={() => void (bar.held = false)}
          {...(tabs ? upward : {})}
          {...({ navRef: nav } as any)}
        >
          <div style={{ transform: `translateY(-${down}vh)` }}>
            {rows.map((r, i) => {
              const { step, line } = SHAPES[shapeOf(r)];
              const col = colAt(r);
              const fits = fitsOf(r);
              // Die Auswahl bleibt an zweiter Stelle: So sieht man, dass es links zurückgeht.
              const shift = clamp(col - 1, Math.max(0, r.titles.length - fits));
              return (
                <div key={r.id} className={`hs-trow ${i === at ? "hs-on" : ""}`} style={{ height: `${line}vh` }}>
                  <h3>{r.title}</h3>
                  <div className="hs-ttrack" style={{ transform: `translateX(-${shift * step}vh)` }}>
                    {Math.abs(i - at) <= 1 &&
                      r.titles.map(
                        (t, n) =>
                          n >= shift - 2 &&
                          n <= shift + fits + 3 && (
                            <div key={t.id} className="hs-tslot" style={{ left: `${n * step}vh` }} onClick={(e) => (e.stopPropagation(), goCol(r, n), activate())}>
                              <Card title={t} poster={shapeOf(r) === "poster"} chosen={i === at && n === col} />
                            </div>
                          ),
                      )}
                  </div>
                </div>
              );
            })}
          </div>
        </Focusable>
      </Focusable>
    </div>
  );
}

/** Eine Reihe Folgen; für die Seite einer Sendung. */
export function Episodes({ titles, at, ratio }: { titles: Title[]; at: number; ratio: number }) {
  const step = 41.2;
  const fits = Math.max(1, Math.floor((ratio * (100 - 2 * PAD_VW) + GAP) / step));
  const shift = clamp(at - 1, Math.max(0, titles.length - fits));
  return (
    <div className="hs-ttrack" style={{ transform: `translateX(-${shift * step}vh)` }}>
      {titles.map(
        (t, n) =>
          n >= shift - 2 &&
          n <= shift + fits + 3 && (
            <div key={t.id} className="hs-tslot" style={{ left: `${n * step}vh` }}>
              <Card title={t} poster={false} chosen={n === at} numbered />
            </div>
          ),
      )}
    </div>
  );
}
