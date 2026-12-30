import { Focusable, GamepadButton, GamepadEvent, Navigation } from "@decky/ui";
import { useCallback, useEffect, useState } from "react";
import { FaGamepad } from "react-icons/fa";

import { Browse, step, useLayout } from "./Browse";
import { FOCUSED } from "./common";
import { FILM_SUBS, FilmSub, filmApps, loadFilms, useFilme } from "./filme";
import { consoleApps, loadConsoles, myRomApps, useKonsolen } from "./konsolen";
import { refresh as refreshLaufzeit, useLaufzeit } from "./laufzeit";
import { MEDIATHEK_CHANNELS, loadMediathek, mediathekApps, selectMediathekChannel, useMediathek } from "./mediathek";
import { field } from "./search";
import { Wheel } from "./Wheel";
import { App, Sort, Sub, VIEWS, ViewId, appsFor, byRecent, frontFor, launchers, play, subsFor } from "./steam";
import { loadStreaming, streamingApps, useStreaming } from "./streaming";
import { TV_GUIDE_ROUTE, TvSub, loadTv, tvApps, tvSubs, useTv } from "./tv";

const SHAPES = ["wheel", "grid"] as const;
const RECENT_MAX = 30;
const REFRESH_MS = 5000;
const REFRESH_EMPTY_MS = 1000;

/** Bleibt erhalten, wenn man aus einem Spiel zur Startseite zurückkommt. */
const memory: { view: ViewId; sort: Sort; subs: Partial<Record<ViewId, Sub>>; appid?: number } = { view: "recent", sort: "recent", subs: {} };
const subOf = (view: ViewId): Sub => memory.subs[view] ?? "all";

/** Reiter, in denen auch Konsolenspiele stehen. */
const isMixed = (view: ViewId) => view === "recent" || view === "favorites";

function listFor(view: ViewId, sort: Sort, sub: Sub): App[] {
  const apps = appsFor(view, sort, sub);
  if (view === "consoles") return consoleApps();
  if (view === "films") return filmApps(sub as FilmSub, sort);
  if (view === "tv") return sub === "mediathek" ? mediathekApps(sort) : sub === "streaming" ? streamingApps(sort) : tvApps(sub as TvSub, sort);
  if (view === "favorites") return [...apps, ...myRomApps(view, sort === "recent")];
  return view === "recent" ? [...apps, ...myRomApps(view, true)].sort(byRecent).slice(0, RECENT_MAX) : apps;
}

export function Home() {
  const [view, setView] = useState<ViewId>(memory.view);
  const [sort, setSort] = useState<Sort>(memory.sort);
  const [sub, setSub] = useState<Sub>(subOf(memory.view));
  const [apps, setApps] = useState<App[]>(() => listFor(memory.view, memory.sort, subOf(memory.view)));
  const [layout, toggleLayout] = useLayout("start");
  const [filmLayout, toggleFilmLayout] = useLayout("filme");
  const [tvLayout, toggleTvLayout] = useLayout("tv");
  const [shape, toggleShape] = useLayout("konsolen", SHAPES);
  const { entries, waiting: readingLaufzeit } = useLaufzeit();
  const { version, error, ready, waiting: readingConsoles } = useKonsolen();
  const films = useFilme();
  const tv = useTv();
  const mediathek = useMediathek();
  const streaming = useStreaming();
  const views = VIEWS.filter((v) => (v.id !== "films" || films.set) && (v.id !== "tv" || tv.set));
  memory.view = view;
  memory.sort = sort;
  memory.subs[view] = sub;

  // Nach einem Spiel frisch lesen; beim allerersten Mal genügt das Gemerkte, der Rest folgt von selbst.
  useEffect(() => {
    if (!ready || isMixed(memory.view)) void loadConsoles(ready);
    void loadFilms(memory.view === "films");
    void loadTv(memory.view === "tv");
    void loadStreaming();
    if (memory.view === "tv" && subOf("tv") === "mediathek") void loadMediathek(true);
    // Die nächste Suche fängt leer an.
    field.set("");
  }, []);

  // Liste aktuell halten; nur neu zeichnen, wenn sich wirklich etwas geändert hat.
  useEffect(() => {
    const key = (l: App[]) => l.map((a) => `${a.appid}:${a.installed}:${a.own?.status}:${a.own?.progress}:${a.own?.seen}:${a.own?.favorite}`).join();
    const refresh = () => setApps((old) => ((next) => (key(next) === key(old) ? old : next))(listFor(view, sort, sub)));
    refresh();
    const timer = window.setInterval(refresh, apps.length ? REFRESH_MS : REFRESH_EMPTY_MS);
    return () => window.clearInterval(timer);
  }, [view, sort, sub, entries, version, films.version, tv.version, mediathek.version, streaming.version, apps.length === 0]);

  const show = useCallback((v: ViewId, next: Sub = subOf(v)) => {
    memory.appid = undefined;
    setApps(listFor(v, memory.sort, next));
    setView(v);
    setSub(next);
    if (v === "stores") refreshLaufzeit().catch((e) => console.error("[heimspiel]", e));
    if (v === "films") void loadFilms();
    if (v === "tv") {
      void loadTv();
      if (next === "mediathek") void loadMediathek();
      if (next === "streaming") void loadStreaming();
    }
    if (v === "consoles" || isMixed(v)) void loadConsoles();
  }, []);
  const toggleSort = useCallback(() => {
    memory.appid = undefined;
    setSort((s) => (s === "recent" ? "name" : "recent"));
  }, []);
  const onPick = useCallback((appid: number) => void (memory.appid = appid), []);
  const subs = view === "stores" ? subsFor() : view === "films" ? FILM_SUBS : view === "tv" ? tvSubs() : [];
  const onButtonDown = (e: GamepadEvent) => {
    const button = e.detail?.button;
    if (button === GamepadButton.BUMPER_LEFT) show(step(views, view, -1));
    else if (button === GamepadButton.BUMPER_RIGHT) show(step(views, view, 1));
    // Aus der Mitte einer langen Liste wäre der Weg nach oben zur Auswahl weit.
    else if (subs.length && button === GamepadButton.SELECT) show(view, step(subs, sub, 1));
  };

  const tabs = (
    <>
      <Focusable className="hs-tabs" flow-children="row">
        <span className="hs-key">L1</span>
        {views.map((v) => (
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
          {view === "tv" && (
            <Focusable className="hs-sub" focusClassName={FOCUSED} noFocusRing onActivate={() => Navigation.Navigate(TV_GUIDE_ROUTE)}>
              TV-Zeitschrift
            </Focusable>
          )}
        </Focusable>
      )}
      {view === "tv" && sub === "mediathek" && (
        <Focusable className="hs-subs hs-mfilters" flow-children="row">
          {MEDIATHEK_CHANNELS.map((c) => (
            <Focusable
              key={c.id || "all"}
              className={`hs-sub ${c.id === mediathek.channel ? "hs-on" : ""}`}
              focusClassName={FOCUSED}
              noFocusRing
              onActivate={() => selectMediathekChannel(c.id)}
            >
              {c.label}
            </Focusable>
          ))}
        </Focusable>
      )}
      {view === "consoles" && error && <div className="hs-warn">{error}</div>}
      {view === "films" && films.error && <div className="hs-warn hs-under">{films.error}</div>}
      {view === "tv" && sub !== "mediathek" && sub !== "streaming" && tv.error && <div className="hs-warn hs-under">{tv.error}</div>}
      {view === "tv" && sub === "mediathek" && mediathek.error && <div className="hs-warn hs-under">{mediathek.error}</div>}
      {view === "tv" && sub === "streaming" && streaming.error && <div className="hs-warn hs-under">{streaming.error}</div>}
    </>
  );
  const consoles = view === "consoles";
  const recent = view === "recent";
  const tvWaiting = sub === "mediathek" ? mediathek.waiting : sub === "streaming" ? streaming.waiting : tv.waiting;
  // Sonst rutschten die Konsolenspiele nachträglich zwischen die anderen.
  const early = isMixed(view) && !ready;
  if (consoles && shape === "wheel") return <Wheel apps={apps} start={memory.appid} onPick={onPick} onLayout={toggleShape} onButtonDown={onButtonDown} tabs={tabs} loading={readingConsoles} />;
  return (
    <Browse
      apps={early ? [] : apps}
      gridKey={`${view}-${sort}-${sub}-${sub === "mediathek" ? mediathek.channel : ""}`}
      letters={!consoles && !recent && !(view === "tv" && sub === "streaming")}
      front={frontFor(view, sort, sub)}
      layout={consoles ? "grid" : view === "films" ? filmLayout : view === "tv" ? tvLayout : layout}
      onLayout={consoles ? toggleShape : view === "films" ? toggleFilmLayout : view === "tv" ? toggleTvLayout : toggleLayout}
      layoutLabel={consoles ? "Als Karussell" : undefined}
      start={memory.appid}
      onPick={onPick}
      onSort={consoles || recent ? undefined : toggleSort}
      onButtonDown={onButtonDown}
      hints={subs.length ? { [GamepadButton.SELECT]: view === "films" ? "Filme oder Serien" : view === "tv" ? "Bereich wechseln" : "Store wechseln" } : undefined}
      stars={view !== "favorites"}
      loading={early || (view === "stores" && readingLaufzeit) || (consoles && readingConsoles) || (view === "films" && films.waiting) || (view === "tv" && tvWaiting)}
      empty={recent ? "Noch nichts gespielt." : "Hier ist noch nichts."}
      ratio={consoles ? 1 : view === "tv" ? 1.35 : undefined}
      tabs={tabs}
    />
  );
}
