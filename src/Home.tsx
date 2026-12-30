import { Focusable, GamepadButton, GamepadEvent } from "@decky/ui";
import { useCallback, useEffect, useState } from "react";
import { FaGamepad } from "react-icons/fa";

import { Browse, step, useLayout } from "./Browse";
import { FOCUSED } from "./common";
import { consoleApps, loadConsoles, useKonsolen } from "./konsolen";
import { refresh as refreshLaufzeit, useLaufzeit } from "./laufzeit";
import { Wheel } from "./Wheel";
import { App, Sort, Sub, VIEWS, ViewId, appsFor, frontFor, launchers, play, subsFor } from "./steam";

const SHAPES = ["wheel", "grid"] as const;
const REFRESH_MS = 5000;
const REFRESH_EMPTY_MS = 1000;

/** Bleibt erhalten, wenn man aus einem Spiel zur Startseite zurückkommt. */
const memory: { view: ViewId; sort: Sort; sub: Sub; appid?: number } = { view: "installed", sort: "recent", sub: "all" };

const listFor = (view: ViewId, sort: Sort, sub: Sub): App[] => [...appsFor(view, sort, sub), ...(view === "consoles" ? consoleApps() : [])];

export function Home() {
  const [view, setView] = useState<ViewId>(memory.view);
  const [sort, setSort] = useState<Sort>(memory.sort);
  const [sub, setSub] = useState<Sub>(memory.sub);
  const [apps, setApps] = useState<App[]>(() => listFor(memory.view, memory.sort, memory.sub));
  const [layout, toggleLayout] = useLayout("start");
  const [shape, toggleShape] = useLayout("konsolen", SHAPES);
  const { entries, waiting: readingLaufzeit } = useLaufzeit();
  const { version, error, waiting: readingConsoles } = useKonsolen();
  memory.view = view;
  memory.sort = sort;
  memory.sub = sub;

  // Liste aktuell halten; nur neu zeichnen, wenn sich wirklich etwas geändert hat.
  useEffect(() => {
    const key = (l: App[]) => l.map((a) => `${a.appid}:${a.installed}:${a.own?.status}`).join();
    const refresh = () => setApps((old) => ((next) => (key(next) === key(old) ? old : next))(listFor(view, sort, sub)));
    refresh();
    const timer = window.setInterval(refresh, apps.length ? REFRESH_MS : REFRESH_EMPTY_MS);
    return () => window.clearInterval(timer);
  }, [view, sort, sub, entries, version, apps.length === 0]);

  const show = useCallback((v: ViewId, next: Sub = memory.sub) => {
    memory.appid = undefined;
    setApps(listFor(v, memory.sort, next));
    setView(v);
    setSub(next);
    if (v === "stores") refreshLaufzeit().catch((e) => console.error("[heimspiel]", e));
    if (v === "consoles") void loadConsoles();
  }, []);
  const toggleSort = useCallback(() => {
    memory.appid = undefined;
    setSort((s) => (s === "recent" ? "name" : "recent"));
  }, []);
  const onPick = useCallback((appid: number) => void (memory.appid = appid), []);
  const subs = view === "stores" ? subsFor() : [];
  const onButtonDown = (e: GamepadEvent) => {
    const button = e.detail?.button;
    if (button === GamepadButton.BUMPER_LEFT) show(step(VIEWS, view, -1));
    else if (button === GamepadButton.BUMPER_RIGHT) show(step(VIEWS, view, 1));
    // Aus der Mitte einer langen Liste wäre der Weg nach oben zur Auswahl weit.
    else if (subs.length && button === GamepadButton.SELECT) show(view, step(subs, sub, 1));
  };

  const tabs = (
    <>
      <Focusable className="hs-tabs" flow-children="row">
        <span className="hs-key">L1</span>
        {VIEWS.map((v) => (
          <Focusable key={v.id} className={`hs-tab ${v.id === view ? "hs-on" : ""}`} focusClassName={FOCUSED} noFocusRing onActivate={() => show(v.id)}>
            {v.label}
          </Focusable>
        ))}
        <span className="hs-key">R1</span>
        {launchers().map(({ app, kind }) => (
          <Focusable key={app.appid} className={`hs-app hs-${kind}`} focusClassName={FOCUSED} noFocusRing onActivate={() => play(app)} onOKActionDescription="Öffnen">
            <i>{kind === "laufzeit" ? <FaGamepad /> : "ES"}</i>
            <span>{app.display_name} öffnen</span>
          </Focusable>
        ))}
      </Focusable>
      {subs.length > 0 && (
        <Focusable className="hs-subs" flow-children="row">
          {subs.map((x) => (
            <Focusable key={x.id} className={`hs-sub ${x.id === sub ? "hs-on" : ""}`} focusClassName={FOCUSED} noFocusRing onActivate={() => show(view, x.id)}>
              {x.label}
            </Focusable>
          ))}
        </Focusable>
      )}
      {view === "consoles" && error && <div className="hs-warn">{error}</div>}
    </>
  );
  const consoles = view === "consoles";
  if (consoles && shape === "wheel") return <Wheel apps={apps} start={memory.appid} onPick={onPick} onLayout={toggleShape} onButtonDown={onButtonDown} tabs={tabs} loading={readingConsoles} />;
  return (
    <Browse
      apps={apps}
      gridKey={`${view}-${sort}-${sub}`}
      letters={!consoles}
      front={frontFor(view, sort, sub)}
      layout={consoles ? "grid" : layout}
      onLayout={consoles ? toggleShape : toggleLayout}
      layoutLabel={consoles ? "Als Karussell" : undefined}
      start={memory.appid}
      onPick={onPick}
      onSort={consoles ? undefined : toggleSort}
      onButtonDown={onButtonDown}
      hints={subs.length ? { [GamepadButton.SELECT]: "Store wechseln" } : undefined}
      loading={(view === "stores" && readingLaufzeit) || (consoles && readingConsoles)}
      empty="Hier ist noch nichts."
      ratio={consoles ? 1 : undefined}
      tabs={tabs}
    />
  );
}
