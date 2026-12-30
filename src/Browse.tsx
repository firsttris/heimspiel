import { Focusable, GamepadEvent } from "@decky/ui";
import { CSSProperties, ReactNode, memo, useEffect, useMemo, useRef, useState } from "react";

import { Art, Btn, FOCUSED } from "./common";
import { App, actionLabel, badge, coverUrls, heroUrls, isLauncher, isPlayable, logoUrls, openDetails, play, statusText } from "./steam";
import { CSS } from "./styles";

/** Kurz warten, bevor das große Bild wechselt, sonst flackert es beim schnellen Durchblättern. */
const HERO_DELAY_MS = 120;
const FEW = 4;
/** So viele Karten über die gewählte hinaus werden gezeichnet; mehrere Hundert auf einmal wären träge. */
const AHEAD = 60;
/** Höhe einer Karte in vh; die Breite folgt aus dem Seitenverhältnis. */
const CARD_HEIGHT = 26.4;

const Card = memo(function Card({ app, first, onSort }: { app: App; first: boolean; onSort?: () => void }) {
  const tag = badge(app);
  const direct = isLauncher(app);
  const color = app.own?.color;
  return (
    <Focusable
      className={`hs-card ${isPlayable(app) ? "" : "hs-off"} ${color ? "hs-console" : ""}`}
      style={color ? ({ "--hs-tile": color } as CSSProperties) : undefined}
      focusClassName={FOCUSED}
      noFocusRing
      preferredFocus={first}
      onActivate={() => (direct ? play(app) : openDetails(app))}
      onOKActionDescription={direct ? "Öffnen" : "Ansehen"}
      onSecondaryButton={direct || !isPlayable(app) ? undefined : () => play(app)}
      onSecondaryActionDescription={direct || !isPlayable(app) ? undefined : "Direkt starten"}
      onOptionsButton={onSort}
      onOptionsActionDescription={onSort && "Sortieren"}
      {...({ "data-appid": app.appid } as any)}
    >
      <Art urls={coverUrls(app)} fallback={<div className="hs-noart">{app.display_name}</div>} />
      {tag && <div className="hs-badge">{tag}</div>}
    </Focusable>
  );
});

function scrollTo(grid: HTMLElement, el: HTMLElement) {
  const g = grid.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const top = g.height * 0.06;
  const bottom = g.height * 0.8;
  const delta = r.top - g.top < top ? r.top - g.top - top : r.bottom - g.top > bottom ? r.bottom - g.top - bottom : 0;
  if (delta) grid.scrollBy({ top: delta, behavior: "smooth" });
}

interface Props {
  apps: App[];
  /** Ändert sich, wenn das Raster neu beginnt; der Fokus springt dann auf `start`. */
  gridKey: string;
  start?: number;
  onPick: (appid: number) => void;
  onSort?: () => void;
  onButtonDown: (e: GamepadEvent) => void;
  tabs: ReactNode;
  empty: string;
  ratio?: number;
}

/** Raster mit großem Bild darüber: die Startseite und die Spiele einer Konsole. */
export function Browse({ apps, gridKey, start, onPick, onSort, onButtonDown, tabs, empty, ratio = 2 / 3 }: Props) {
  const [picked, setPicked] = useState(start);
  const [hero, setHero] = useState<App | undefined>();
  const root = useRef<HTMLDivElement>(null);
  const gridNav = useRef<any>(null);

  const app = apps.find((a) => a.appid === picked) ?? apps.find((a) => a.appid === start) ?? apps[0];
  useEffect(() => {
    const timer = window.setTimeout(() => setHero(app), HERO_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [app]);

  // Steam setzt die Fokus-Klasse; das ist das verlässlichste Zeichen, welche Karte gewählt ist.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const observer = new MutationObserver((records) => {
      for (const { target } of records) {
        const card = target as HTMLElement;
        if (!card.dataset.appid || !card.classList.contains(FOCUSED)) continue;
        setPicked(Number(card.dataset.appid));
        onPick(Number(card.dataset.appid));
        if (card.parentElement) scrollTo(card.parentElement, card);
      }
    });
    observer.observe(el, { subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  // Beim Öffnen und nach einem Wechsel gehört der Fokus ins Raster, nicht auf die Reiter.
  const none = apps.length === 0;
  useEffect(() => {
    setPicked(start);
    if (none) return;
    const timer = window.setTimeout(() => gridNav.current?.TakeFocus?.(), 40);
    return () => window.clearTimeout(timer);
  }, [gridKey, none]);

  const index = Math.max(apps.findIndex((a) => a.appid === picked), apps.findIndex((a) => a.appid === start), 0);
  // In Schritten, damit nicht jede Bewegung alles neu zeichnet.
  const limit = Math.ceil((index + AHEAD) / AHEAD) * AHEAD;
  const cards = useMemo(() => {
    const known = apps.some((a) => a.appid === start);
    return apps.slice(0, limit).map((a, i) => <Card key={a.appid} app={a} first={known ? a.appid === start : i === 0} onSort={onSort} />);
  }, [apps, limit, gridKey, onSort]);

  const text = app?.own?.text;
  return (
    <div className="hs-root" ref={root}>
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
        {app && (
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
        {none ? (
          <div className="hs-empty">{empty}</div>
        ) : (
          <Focusable
            key={gridKey}
            className={`hs-grid ${apps.length <= FEW ? "hs-few" : ""}`}
            style={{ "--hs-ratio": ratio, "--hs-card": `${(CARD_HEIGHT * ratio).toFixed(1)}vh` } as CSSProperties}
            flow-children="grid"
            {...({ navRef: gridNav } as any)}
          >
            {cards}
          </Focusable>
        )}
      </Focusable>
    </div>
  );
}

/** Nächster oder voriger Eintrag einer Liste, am Ende wieder von vorn. */
export const step = <T,>(list: { id: T }[], now: T, dir: number): T =>
  list[(Math.max(0, list.findIndex((x) => x.id === now)) + dir + list.length) % list.length].id;
