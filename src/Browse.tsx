import { Focusable, GamepadEvent } from "@decky/ui";
import { CSSProperties, ReactNode, useCallback, useEffect, useState } from "react";

import { Art, Btn } from "./common";
import { Items, Jump, Layout } from "./Items";
import { Side } from "./Side";
import { App, actionLabel, coverUrls, heroUrls, logoUrls, openDetails, play, statusText } from "./steam";
import { CSS } from "./styles";

/** Kurz warten, bevor das große Bild wechselt, sonst flackert es beim schnellen Durchblättern. */
const HERO_DELAY_MS = 120;

/** Raster oder Liste, je Bereich gemerkt, auch über einen Neustart. */
export function useLayout(area: string): [Layout, () => void] {
  const key = `heimspiel-ansicht-${area}`;
  const [layout, setLayout] = useState<Layout>(() => (localStorage.getItem(key) === "list" ? "list" : "grid"));
  const toggle = useCallback(
    () =>
      setLayout((old) => {
        const next = old === "list" ? "grid" : "list";
        localStorage.setItem(key, next);
        return next;
      }),
    [key],
  );
  return [layout, toggle];
}

interface Props {
  apps: App[];
  /** Ändert sich, wenn die Auswahl neu beginnt; der Fokus springt dann auf `start`. */
  gridKey: string;
  start?: number;
  jump?: Jump;
  layout?: Layout;
  onLayout?: () => void;
  onPick: (appid: number) => void;
  onSort?: () => void;
  onButtonDown: (e: GamepadEvent) => void;
  tabs: ReactNode;
  empty: string;
  ratio?: number;
}

/** Raster oder Liste mit großem Bild dazu: die Startseite und die Spiele einer Konsole. */
export function Browse({ apps, gridKey, start, jump, layout = "grid", onLayout, onPick, onSort, onButtonDown, tabs, empty, ratio = 2 / 3 }: Props) {
  const [picked, setPicked] = useState(start);
  const [hero, setHero] = useState<App | undefined>();

  const app = apps.find((a) => a.appid === picked) ?? apps.find((a) => a.appid === start) ?? apps[0];
  useEffect(() => {
    const timer = window.setTimeout(() => setHero(app), HERO_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [app]);
  useEffect(() => setPicked(start), [gridKey]);
  const pick = useCallback((appid: number) => (setPicked(appid), onPick(appid)), [onPick]);

  const list = layout === "list";
  const text = app?.own?.text;
  return (
    <div className={`hs-root ${list ? "hs-aslist" : ""}`}>
      <style>{CSS}</style>
      <div className="hs-back">
        {hero && (
          <div className={`hs-hero ${hero.own?.color ? "hs-glow" : ""}`} key={hero.appid} style={{ "--hs-tile": hero.own?.color } as CSSProperties}>
            {hero.own?.color ? <Art urls={coverUrls(hero)} /> : <Art urls={heroUrls(hero)} />}
          </div>
        )}
        <div className="hs-shade" />
      </div>
      <Focusable className="hs-content" flow-children="column" onButtonDown={onButtonDown}>
        {tabs}
        {/* In der Liste liegt alles auf A und X; Knöpfe daneben wären nur ein Umweg. */}
        {list && hero && <Side key={hero.appid} app={hero} />}
        {!list && app && (
          <div className="hs-info">
            <Art className="hs-logo" key={app.appid} urls={logoUrls(app)} fallback={<div className="hs-title">{app.display_name}</div>} />
            <div className="hs-meta">{statusText(app)}</div>
            {text && <div className="hs-text">{text}</div>}
            <Focusable className="hs-buttons" flow-children="row">
              <Btn main onActivate={() => play(app)}>{actionLabel(app)}</Btn>
              {!app.own?.direct && <Btn onActivate={() => openDetails(app)}>Details</Btn>}
            </Focusable>
          </div>
        )}
        {apps.length === 0 ? (
          <div className="hs-empty">{empty}</div>
        ) : (
          <Items key={`${gridKey}-${layout}`} {...{ apps, layout, jump, ratio, onSort, onLayout }} start={app?.appid ?? start} onPick={pick} />
        )}
      </Focusable>
    </div>
  );
}

/** Nächster oder voriger Eintrag einer Liste, am Ende wieder von vorn. */
export const step = <T,>(list: { id: T }[], now: T, dir: number): T =>
  list[(Math.max(0, list.findIndex((x) => x.id === now)) + dir + list.length) % list.length].id;
