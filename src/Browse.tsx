import { Focusable, GamepadButton, GamepadEvent } from "@decky/ui";
import { CSSProperties, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { onUp, upward } from "./Bar";
import { Art, Btn } from "./common";
import { Ghosts, Items, Jump, Layout, frame } from "./Items";
import { Regal } from "./Regal";
import { Side } from "./Side";
import { App, FRONT, actionLabel, coverUrls, heroUrls, isShelved, letterOf, logoUrls, openDetails, play, statusText } from "./steam";
import { CSS } from "./styles";

/** Kurz warten, bevor das große Bild wechselt, sonst flackert es beim schnellen Durchblättern. */
const HERO_DELAY_MS = 120;

const PLAIN = ["grid", "list"] as const;
/** Bereiche, in denen man auch vor dem Regal stehen kann. */
export const SHELVED = ["grid", "list", "regal"] as const;
/** Welche seiner Ansichten ein Bereich zeigt; gemerkt, auch über einen Neustart. Die erste gilt am Anfang. Dazu, wie es weitergeht und was dann kommt. */
export function useLayout<T extends string = Layout>(area: string, all: readonly T[] = PLAIN as readonly any[]): [T, () => void, T] {
  const key = `heimspiel-ansicht-${area}`;
  const [layout, setLayout] = useState<T>(() => all.find((l) => l === localStorage.getItem(key)) ?? all[0]);
  const next = all[(all.indexOf(layout) + 1) % all.length];
  const toggle = useCallback(() => {
    localStorage.setItem(key, next);
    setLayout(next);
  }, [key, next]);
  return [layout, toggle, next];
}

interface Props {
  apps: App[];
  /** Ändert sich, wenn die Auswahl neu beginnt; der Fokus springt dann auf `start`. */
  gridKey: string;
  start?: number;
  /** L2 und R2 springen zum vorigen und nächsten Anfangsbuchstaben. */
  letters?: boolean;
  /** Was vor dem Alphabet steht, etwa zuletzt gespielte Spiele. */
  front?: (a: App) => boolean;
  layout?: Layout;
  onLayout?: () => void;
  /** Wohin die Menütaste umschaltet, etwa „Als Liste“. */
  layoutLabel?: string;
  onPick: (appid: number) => void;
  onSort?: () => void;
  /** Was Y tut, wenn nicht sortieren. */
  sortLabel?: string;
  onButtonDown: (e: GamepadEvent) => void;
  /** Weitere Tasten für Steams Leiste unten. */
  hints?: Record<number, string>;
  tabs: ReactNode;
  empty: string;
  /** Es kommen noch Spiele nach. */
  loading?: boolean;
  ratio?: number;
  /** Favoriten mit Stern markieren; überflüssig, wo nur Favoriten stehen. */
  stars?: boolean;
  mixed?: boolean;
  /** Es wird gerade getippt: kein großes Bild, die Treffer stehen über der Bildschirmtastatur. */
  typing?: boolean;
  /** Mit Leiste darüber: B und Hoch führen hinauf. */
  home?: boolean;
  /** Das Regal ist ein einzelnes Brett aus der Nähe. */
  board?: boolean;
  onBoard?: (dir: number) => boolean;
}

/** Raster oder Liste mit großem Bild dazu: die Startseite und die Spiele einer Konsole. */
export function Browse({
  apps,
  gridKey,
  start,
  letters,
  front,
  layout: wanted = "grid",
  onLayout,
  layoutLabel,
  onPick,
  onSort,
  sortLabel,
  onButtonDown,
  hints,
  tabs,
  empty,
  loading,
  ratio = 2 / 3,
  stars = true,
  mixed,
  typing,
  home,
  board,
  onBoard,
}: Props) {
  const [picked, setPicked] = useState(start);
  const [hero, setHero] = useState<App | undefined>();
  /** Ohne 3D-Grafik bleibt es beim Raster. */
  const [flat, setFlat] = useState(false);
  const shelved = wanted === "regal" && !flat && !typing && apps.length > 0 && apps.every(isShelved);
  const layout = wanted === "regal" && !shelved ? "grid" : wanted;

  const app = apps.find((a) => a.appid === picked) ?? apps.find((a) => a.appid === start) ?? apps[0];
  useEffect(() => {
    const timer = window.setTimeout(() => setHero(app), HERO_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [app]);
  /** Sofort aktuell, auch wenn mehrere Sprünge schneller kommen, als gezeichnet wird. */
  const at = useRef(start);
  useEffect(() => {
    at.current = start;
    setPicked(start);
  }, [gridKey]);
  const pick = useCallback(
    (appid: number) => {
      at.current = appid;
      setPicked(appid);
      onPick(appid);
    },
    [onPick],
  );

  const [jump, setJump] = useState<Jump>();
  const groupOf = (a: App) => (front?.(a) ? FRONT : (a.own?.group ?? letterOf(a.display_name)));
  /** Die Anfangsbuchstaben in gezeigter Reihenfolge, je mit dem ersten Spiel. */
  const groups = useMemo(() => {
    const found = new Map<string, number>();
    if (letters) for (const a of apps) if (!found.has(groupOf(a))) found.set(groupOf(a), a.appid);
    return [...found].map(([id, appid]) => ({ id, appid }));
  }, [apps, letters, front]);
  const here = app && groupOf(app);
  const leap = (dir: number) => {
    const now = apps.find((a) => a.appid === at.current) ?? apps[0];
    if (!now || groups.length < 2) return;
    const target = step(groups, groupOf(now), dir);
    const { appid } = groups.find((g) => g.id === target)!;
    pick(appid);
    setJump((old) => ({ appid, n: (old?.n ?? 0) + 1 }));
  };
  const buttonDown = (e: GamepadEvent) => {
    const button = e.detail?.button;
    if (letters && button === GamepadButton.TRIGGER_LEFT) leap(-1);
    else if (letters && button === GamepadButton.TRIGGER_RIGHT) leap(1);
    else onButtonDown(e);
  };

  const list = layout === "list";
  const text = app?.own?.text;
  return (
    <div className={`hs-root ${shelved ? "hs-asregal" : ""} ${list ? "hs-aslist" : ""} ${typing ? "hs-typing" : ""}`}>
      <style>{CSS}</style>
      {!shelved && (
        <div className="hs-back">
          {hero && (
            <div className={`hs-hero ${hero.own?.color ? "hs-glow" : ""}`} key={hero.appid} style={{ "--hs-tile": hero.own?.color } as CSSProperties}>
              {hero.own?.color ? <Art urls={coverUrls(hero)} /> : <Art urls={heroUrls(hero)} />}
            </div>
          )}
          <div className="hs-shade" />
        </div>
      )}
      <Focusable className="hs-content" flow-children="column" onButtonDown={buttonDown} actionDescriptionMap={hints}>
        {tabs}
        {groups.length > 1 && (
          <div className={`hs-abc ${groups.some((g) => g.id.length > 1) ? "hs-years" : ""}`}>
            <span className="hs-key">L2</span>
            {groups.map((g) => (
              <span key={g.id} className={g.id === here ? "hs-on" : ""}>
                {g.id}
              </span>
            ))}
            <span className="hs-key">R2</span>
          </div>
        )}
        {jump && (
          <div className={`hs-letter ${(here?.length ?? 0) > 1 ? "hs-years" : ""}`} key={jump.n}>
            {here}
          </div>
        )}
        {/* In der Liste liegt alles auf A und X; Knöpfe daneben wären nur ein Umweg. */}
        {list && hero && <Side key={hero.appid} app={hero} />}
        {!list && !shelved && app && (
          <div className="hs-info">
            <Art className="hs-logo" key={app.appid} urls={logoUrls(app)} fallback={<div className="hs-title">{app.display_name}</div>} />
            <div className="hs-meta">{statusText(app)}</div>
            {text && <div className="hs-text">{text}</div>}
            <Focusable className="hs-buttons" flow-children="row" {...(home ? { ...upward, onGamepadDirection: onUp } : {})}>
              <Btn main onActivate={() => play(app)}>
                {actionLabel(app)}
              </Btn>
              {!app.own?.direct && <Btn onActivate={() => openDetails(app)}>Details</Btn>}
            </Focusable>
          </div>
        )}
        {shelved ? (
          <Regal key={gridKey} {...{ apps, jump, groupOf, onSort, sortLabel, onLayout, layoutLabel, home, board, onBoard }} passive={typing} start={app?.appid ?? start} onPick={pick} onFail={() => setFlat(true)} />
        ) : apps.length === 0 ? (
          loading ? (
            <div {...frame(layout, ratio)}>
              <Ghosts layout={layout} />
            </div>
          ) : (
            <div className="hs-empty">{empty}</div>
          )
        ) : (
          <Items key={`${gridKey}-${layout}`} {...{ apps, layout, jump, ratio, loading, onSort, sortLabel, onLayout, layoutLabel, stars, mixed, home }} passive={typing} start={app?.appid ?? start} onPick={pick} />
        )}
      </Focusable>
    </div>
  );
}

/** Nächster oder voriger Eintrag einer Liste, am Ende wieder von vorn. */
export const step = <T,>(list: { id: T }[], now: T, dir: number): T =>
  list[
    (Math.max(
      0,
      list.findIndex((x) => x.id === now),
    ) +
      dir +
      list.length) %
      list.length
  ].id;
