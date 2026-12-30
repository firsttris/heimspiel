import { Focusable, GamepadButton, GamepadEvent } from "@decky/ui";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  App, Sort, VIEWS, ViewId, actionLabel, appsFor, badge, coverUrls, heroUrls, isPlayable, logoUrls, openDetails, play, statusText,
} from "./steam";
import { Art, Btn, FOCUSED } from "./common";
import { CSS } from "./styles";

/** Kurz warten, bevor das große Bild wechselt, sonst flackert es beim schnellen Durchblättern. */
const HERO_DELAY_MS = 120;
const REFRESH_MS = 5000;
const REFRESH_EMPTY_MS = 1000;
const FEW = 4;

/** Bleibt erhalten, wenn man aus einem Spiel zur Startseite zurückkommt. */
const memory: { view: ViewId; sort: Sort; appid?: number } = { view: "all", sort: "recent" };

const Card = memo(function Card({ app, first, onSort }: { app: App; first: boolean; onSort: () => void }) {
  const tag = badge(app);
  return (
    <Focusable
      className={`hs-card ${isPlayable(app) ? "" : "hs-off"}`}
      focusClassName={FOCUSED}
      noFocusRing
      preferredFocus={first}
      onActivate={() => (tag ? play(app) : openDetails(app))}
      onOKActionDescription={tag ? "Öffnen" : "Ansehen"}
      onSecondaryButton={tag || !isPlayable(app) ? undefined : () => play(app)}
      onSecondaryActionDescription={tag || !isPlayable(app) ? undefined : "Direkt starten"}
      onOptionsButton={onSort}
      onOptionsActionDescription="Sortieren"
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

export function Home() {
  const [view, setView] = useState<ViewId>(memory.view);
  const [sort, setSort] = useState<Sort>(memory.sort);
  const [apps, setApps] = useState<App[]>(() => appsFor(memory.view, memory.sort));
  const [picked, setPicked] = useState<number | undefined>(memory.appid);
  const [hero, setHero] = useState<App | undefined>();
  const root = useRef<HTMLDivElement>(null);
  const gridNav = useRef<any>(null);
  memory.view = view;
  memory.sort = sort;
  memory.appid = picked;
  const first = useRef(memory.appid);

  // Liste aktuell halten; nur neu zeichnen, wenn sich wirklich etwas geändert hat.
  useEffect(() => {
    const key = (l: App[]) => l.map((a) => `${a.appid}:${a.installed}`).join();
    const refresh = () => setApps((old) => ((next) => (key(next) === key(old) ? old : next))(appsFor(view, sort)));
    refresh();
    const timer = window.setInterval(refresh, apps.length ? REFRESH_MS : REFRESH_EMPTY_MS);
    return () => window.clearInterval(timer);
  }, [view, sort, apps.length === 0]);

  const app = apps.find((a) => a.appid === picked) ?? apps[0];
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
        if (card.parentElement) scrollTo(card.parentElement, card);
      }
    });
    observer.observe(el, { subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  // Beim Öffnen und nach einem Reiterwechsel gehört der Fokus ins Raster, nicht auf die Reiter.
  const empty = apps.length === 0;
  useEffect(() => {
    if (empty) return;
    const timer = window.setTimeout(() => gridNav.current?.TakeFocus?.(), 40);
    return () => window.clearTimeout(timer);
  }, [view, sort, empty]);

  const show = useCallback((v: ViewId) => {
    setPicked(undefined);
    first.current = undefined;
    setApps(appsFor(v, memory.sort));
    setView(v);
  }, []);
  const toggleSort = useCallback(() => {
    setPicked(undefined);
    first.current = undefined;
    setSort((s) => (s === "recent" ? "name" : "recent"));
  }, []);
  const onButtonDown = (e: GamepadEvent) => {
    const dir = e.detail?.button === GamepadButton.BUMPER_LEFT ? -1 : e.detail?.button === GamepadButton.BUMPER_RIGHT ? 1 : 0;
    if (!dir) return;
    const i = VIEWS.findIndex((v) => v.id === view);
    show(VIEWS[(i + dir + VIEWS.length) % VIEWS.length].id);
  };

  const cards = useMemo(
    () => apps.map((a, i) => <Card key={a.appid} app={a} first={apps.some((x) => x.appid === first.current) ? a.appid === first.current : i === 0} onSort={toggleSort} />),
    [apps, toggleSort],
  );

  return (
    <div className="hs-root" ref={root}>
      <style>{CSS}</style>
      <div className="hs-back">
        {hero && (
          <div className="hs-hero" key={hero.appid}>
            <Art urls={heroUrls(hero)} />
          </div>
        )}
        <div className="hs-shade" />
      </div>
      <Focusable className="hs-content" flow-children="column" onButtonDown={onButtonDown}>
        <Focusable className="hs-tabs" flow-children="row">
          <span className="hs-key">L1</span>
          {VIEWS.map((v) => (
            <Focusable
              key={v.id}
              className={`hs-tab ${v.id === view ? "hs-on" : ""}`}
              focusClassName={FOCUSED}
              noFocusRing
              onActivate={() => show(v.id)}
            >
              {v.label}
            </Focusable>
          ))}
          <span className="hs-key">R1</span>
        </Focusable>
        {app && (
          <div className="hs-info">
            <Art className="hs-logo" key={app.appid} urls={logoUrls(app)} fallback={<div className="hs-title">{app.display_name}</div>} />
            <div className="hs-meta">{statusText(app)}</div>
            <Focusable className="hs-buttons" flow-children="row">
              <Btn main onActivate={() => play(app)}>
                {actionLabel(app)}
              </Btn>
              <Btn onActivate={() => openDetails(app)}>Details</Btn>
            </Focusable>
          </div>
        )}
        {apps.length ? (
          <Focusable
            key={`${view}-${sort}`}
            className={`hs-grid ${apps.length <= FEW ? "hs-few" : ""}`}
            flow-children="grid"
            {...({ navRef: gridNav } as any)}
          >
            {cards}
          </Focusable>
        ) : (
          <div className="hs-empty">Hier ist noch nichts.</div>
        )}
      </Focusable>
    </div>
  );
}
