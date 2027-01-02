import { Focusable, GamepadButton, GamepadEvent } from "@decky/ui";
import { ReactNode, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";

import { bar, onUp, upward, useContent } from "./Bar";
import { Art, FOCUSED } from "./common";
import { App, badge, coverUrls, heroUrls, openDetails, statusText } from "./steam";
import { KIND_NAMES, Kinds, Row } from "./stremio";
import { CSS } from "./styles";

const HERO_DELAY_MS = 120;
/** Maße in vh, passend zu styles.ts: von Karte zu Karte, von Reihe zu Reihe und die Höhe des Fensters darum. */
const STEP = 16.9;
const GAP = 1.9;
const LINE = 31;
const STACK = 53.5;
const PAD_VW = 3.4;

/** Wo man in welchem Bereich stand; bleibt erhalten, wenn man von einem Titel zurückkommt. */
const places: Record<string, { row?: string; cols: Record<string, number> }> = {};

interface Props {
  area: string;
  rows: Row[];
  kinds: Kinds;
  /** Ohne gibt es nur eine Art und nichts umzuschalten. */
  onKinds?: () => void;
  /** Öffnet eine Reihe mit allen Titeln. */
  onOpen: (row: string) => void;
  onLayout?: () => void;
  layoutLabel?: string;
  onButtonDown: (e: GamepadEvent) => void;
  hints?: Record<number, string>;
  tabs: ReactNode;
  loading?: boolean;
  empty: string;
}

const clamp = (n: number, max: number) => Math.max(0, Math.min(max, n));

/** Reihen untereinander, die Titel nach rechts. Wie im Programm ein einziger Fokus, das Steuerkreuz bewegt die Auswahl darin. */
export function Shelves({ area, rows, kinds, onKinds, onOpen, onLayout, layoutLabel, onButtonDown, hints, tabs, loading, empty }: Props) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const nav = useRef<any>(null);
  const place = (places[area] ??= { cols: {} });
  // Heimspiel läuft in einem anderen Fenster als dem, das zu sehen ist; dessen Größe kennt erst das Element.
  const root = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState(16 / 10);
  useLayoutEffect(() => {
    const view = root.current?.ownerDocument.defaultView;
    if (!view) return;
    const measure = () => setRatio(view.innerWidth / view.innerHeight);
    measure();
    view.addEventListener("resize", measure);
    return () => view.removeEventListener("resize", measure);
  }, []);
  const fits = Math.max(1, Math.floor((ratio * (100 - 2 * PAD_VW) + GAP) / STEP));

  // Tasten kommen schneller, als gezeichnet wird: immer frisch aus `place`.
  const rowAt = () =>
    Math.max(
      0,
      rows.findIndex((r) => r.id === place.row),
    );
  /** Gibt es mehr, als in die Reihe passt, steht am Ende noch „Alle“. */
  const sizeOf = (r: Row) => r.apps.length + ((r.total ?? 0) > r.apps.length ? 1 : 0);
  const colAt = (r: Row) => clamp(place.cols[r.id] ?? 0, sizeOf(r) - 1);
  const at = rowAt();
  const row: Row | undefined = rows[at];
  const app: App | undefined = row?.apps[colAt(row)];

  const ready = !!row;
  useEffect(() => {
    if (!ready || bar.held) return;
    const timers = [0, 40, 160].map((ms) => window.setTimeout(() => nav.current?.TakeFocus?.(), ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [ready, area]);
  useContent(() => nav.current?.TakeFocus?.());

  const [hero, setHero] = useState<App>();
  useEffect(() => {
    if (!app) return;
    const timer = window.setTimeout(() => setHero(app), HERO_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [app?.appid]);

  const goCol = (r: Row, col: number) => {
    place.row = r.id;
    place.cols[r.id] = clamp(col, sizeOf(r) - 1);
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
    if (button === GamepadButton.DIR_UP) {
      if (i === 0) return onUp(e);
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
    if (dir && r) goCol(r, colAt(r) + dir * (fits - 1));
    else onButtonDown(e);
  };
  const activate = () => {
    const r = rows[rowAt()];
    const chosen = r?.apps[colAt(r)];
    if (chosen) openDetails(chosen);
    else if (r) onOpen(r.id);
  };

  const down = clamp(at * LINE, Math.max(0, rows.length * LINE - STACK));
  return (
    <div className="hs-root hs-shelves" ref={root}>
      <style>{CSS}</style>
      <div className="hs-back">
        {hero && (
          <div className="hs-hero" key={hero.appid}>
            <Art urls={heroUrls(hero)} />
          </div>
        )}
        <div className="hs-shade" />
      </div>
      <Focusable className="hs-content" flow-children="column" onButtonDown={buttonDown} actionDescriptionMap={{ ...hints, [GamepadButton.TRIGGER_RIGHT]: "Blättern" }}>
        {tabs}
        {onKinds && (
          <div className="hs-kinds">
            <span className="hs-key">Y</span>
            {(Object.keys(KIND_NAMES) as Kinds[]).map((k) => (
              <span key={k} className={k === kinds ? "hs-on" : ""}>
                {KIND_NAMES[k]}
              </span>
            ))}
          </div>
        )}
        {!row && <div className={`hs-empty ${loading ? "hs-pulse" : ""}`}>{loading ? "Wird geladen …" : empty}</div>}
        {row && (
          <div className="hs-info">
            <div className="hs-title">{app ? app.display_name : row.title}</div>
            <div className="hs-meta">{app ? statusText(app) : `Alle ${row.total} Titel ansehen`}</div>
            {app?.own?.text && <div className="hs-text">{app.own.text}</div>}
          </div>
        )}
        {/* Auch ohne Reihen da: Sonst käme man nach einem Filter ohne Treffer nicht mehr zurück. */}
        <Focusable
          className="hs-stack"
          focusClassName={FOCUSED}
          noFocusRing
          onActivate={activate}
          onOKActionDescription={row && !app ? "Alle ansehen" : "Ansehen"}
          onSecondaryButton={row?.total ? () => onOpen(rows[rowAt()].id) : undefined}
          onSecondaryActionDescription={row?.total ? "Ganze Reihe" : undefined}
          onOptionsButton={onKinds}
          onOptionsActionDescription={onKinds && "Filme oder Serien"}
          onMenuButton={onLayout}
          onMenuActionDescription={layoutLabel}
          onGamepadDirection={onDirection}
          onGamepadFocus={() => void (bar.held = false)}
          {...upward}
          {...({ navRef: nav } as any)}
        >
          <div style={{ transform: `translateY(-${down}vh)` }}>
            {rows.map((r, i) => {
              const col = colAt(r);
              const size = sizeOf(r);
              // Die Auswahl bleibt an zweiter Stelle: So sieht man, dass es links zurückgeht.
              const shift = clamp(col - 1, Math.max(0, size - fits));
              const near = Math.abs(i - at) <= 2;
              return (
                <div key={r.id} className={`hs-shelf ${i === at ? "hs-on" : ""}`}>
                  <h3>
                    {r.title}
                    {r.total ? <small>{r.total} Titel</small> : null}
                  </h3>
                  <div className="hs-track" style={{ transform: `translateX(-${shift * STEP}vh)` }}>
                    {near &&
                      Array.from({ length: size }, (_, n) => n)
                        .slice(Math.max(0, shift - 3), shift + fits + 4)
                        .map((n) => {
                          const a = r.apps[n];
                          return (
                            <div key={a ? a.appid : "alle"} className={`hs-card ${i === at && n === col ? "hs-chosen" : ""}`} style={{ left: `${n * STEP}vh` }} onClick={(e) => (e.stopPropagation(), goCol(r, n), activate())}>
                              {a ? <Art urls={coverUrls(a)} wait={<div className="hs-noart hs-wait">{a.display_name}</div>} fallback={<div className="hs-noart">{a.display_name}</div>} /> : <div className="hs-noart">Alle {r.total}</div>}
                              {a && (a.own?.seen || badge(a)) && <div className="hs-badge">{[a.own?.seen && "✓", badge(a)].filter(Boolean).join("  ")}</div>}
                              {a?.own?.progress !== undefined && (
                                <div className="hs-bar hs-stand">
                                  <i style={{ width: `${100 * a.own.progress}%` }} />
                                </div>
                              )}
                            </div>
                          );
                        })}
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
