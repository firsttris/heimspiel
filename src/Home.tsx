import { Focusable, GamepadButton, GamepadEvent } from "@decky/ui";
import { useCallback, useEffect, useState } from "react";
import { FaGamepad } from "react-icons/fa";

import { Browse, step, useLayout } from "./Browse";
import { FOCUSED } from "./common";
import { FILM_SUBS, FilmSub, filmApps, loadFilms, useFilme } from "./filme";
import { consoleApps, loadConsoles, myRomApps, useKonsolen } from "./konsolen";
import { refresh as refreshLaufzeit, useLaufzeit } from "./laufzeit";
import { MEDIATHEK_CHANNELS, loadMediathek, mediathekApps, selectMediathekChannel, useMediathek } from "./mediathek";
import { field } from "./search";
import { Guide } from "./Guide";
import { STREMIO_SUBS, isStremioSub, loadStremio, stremioApps, useStremio } from "./stremio";
import { Wheel } from "./Wheel";
import { App, Sort, Sub, VIEWS, ViewId, appsFor, byRecent, frontFor, launchers, play, subsFor } from "./steam";
import { TvSub, loadTv, tvApps, tvSubs, useTv } from "./tv";

const SHAPES = ["wheel", "grid"] as const;
const TV_SHAPES = ["guide", "grid"] as const;
const RECENT_MAX = 30;
const REFRESH_MS = 5000;
const REFRESH_EMPTY_MS = 1000;

/** Bleibt erhalten, wenn man aus einem Spiel zur Startseite zurückkommt. */
const memory: { view: ViewId; sort: Sort; subs: Partial<Record<ViewId, Sub>>; appid?: number; media: Sort } = { view: "recent", sort: "recent", subs: {}, media: "name" };
const subOf = (view: ViewId): Sub => memory.subs[view] ?? "all";

/** Namarrs und Stremios Unterpunkte, je nachdem, was eingerichtet ist. */
const filmSubs = (namarr: boolean, stremio: boolean) => [...(namarr ? FILM_SUBS : []), ...(stremio ? STREMIO_SUBS : [])];

/** Reiter, in denen auch Konsolenspiele stehen. */
const isMixed = (view: ViewId) => view === "recent" || view === "favorites";

function listFor(view: ViewId, sort: Sort, sub: Sub): App[] {
  const apps = appsFor(view, sort, sub);
  if (view === "consoles") return consoleApps();
  if (view === "films") return isStremioSub(sub) ? stremioApps(sub, sort) : filmApps(sub as FilmSub, sort);
  if (view === "tv") return sub === "mediathek" ? mediathekApps(memory.media) : tvApps(sub as TvSub, sort);
  if (view === "favorites") return [...apps, ...myRomApps(view, sort === "recent")];
  return view === "recent" ? [...apps, ...myRomApps(view, true)].sort(byRecent).slice(0, RECENT_MAX) : apps;
}

export function Home() {
  const [view, setView] = useState<ViewId>(memory.view);
  const [sort, setSort] = useState<Sort>(memory.sort);
  /** Die Mediathek ist zu groß, um sie nur nach Datum zu zeigen; darum merkt sie sich ihre eigene Sortierung. */
  const [mediaSort, setMediaSort] = useState<Sort>(memory.media);
  const [wantedSub, setSub] = useState<Sub>(subOf(memory.view));
  const [apps, setApps] = useState<App[]>(() => listFor(memory.view, memory.sort, subOf(memory.view)));
  const [layout, toggleLayout] = useLayout("start");
  const [filmLayout, toggleFilmLayout] = useLayout("filme");
  const [mediaLayout, toggleMediaLayout] = useLayout("mediathek");
  const [tvLayout, toggleTvLayout] = useLayout("tv", TV_SHAPES);
  const [shape, toggleShape] = useLayout("konsolen", SHAPES);
  const { entries, waiting: readingLaufzeit } = useLaufzeit();
  const { version, error, ready, waiting: readingConsoles } = useKonsolen();
  const films = useFilme();
  const tv = useTv();
  const mediathek = useMediathek();
  const stremio = useStremio();
  const views = VIEWS.filter((v) => (v.id !== "films" || films.set || stremio.set) && (v.id !== "tv" || tv.set));
  // Ohne Namarr beginnt „Filme & Serien“ bei Stremio; das weiß man erst, wenn beide geantwortet haben.
  const offered = view === "films" ? filmSubs(films.set, stremio.set) : [];
  const sub = offered.length && !offered.some((x) => x.id === wantedSub) ? offered[0].id : wantedSub;
  memory.view = view;
  memory.sort = sort;
  memory.subs[view] = wantedSub;

  // Nach einem Spiel frisch lesen; beim allerersten Mal genügt das Gemerkte, der Rest folgt von selbst.
  useEffect(() => {
    if (!ready || isMixed(memory.view)) void loadConsoles(ready);
    void loadFilms(memory.view === "films");
    void loadStremio(memory.view === "films");
    void loadTv(memory.view === "tv");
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
  }, [view, sort, mediaSort, sub, entries, version, films.version, stremio.version, tv.version, mediathek.version, apps.length === 0]);

  const show = useCallback((v: ViewId, next: Sub = subOf(v)) => {
    memory.appid = undefined;
    setApps(listFor(v, memory.sort, next));
    setView(v);
    setSub(next);
    if (v === "stores") refreshLaufzeit().catch((e) => console.error("[heimspiel]", e));
    if (v === "films") {
      void loadFilms();
      void loadStremio();
    }
    if (v === "tv") {
      void loadTv();
      if (next === "mediathek") void loadMediathek();
    }
    if (v === "consoles" || isMixed(v)) void loadConsoles();
  }, []);
  const toggleSort = useCallback(() => {
    memory.appid = undefined;
    setSort((s) => (s === "recent" ? "name" : "recent"));
  }, []);
  const orderMedia = useCallback(() => {
    memory.appid = undefined;
    memory.media = memory.media === "name" ? "recent" : "name";
    setMediaSort(memory.media);
  }, []);
  const onPick = useCallback((appid: number) => void (memory.appid = appid), []);
  const subs = view === "stores" ? subsFor() : view === "films" ? filmSubs(films.set, stremio.set) : view === "tv" ? tvSubs() : [];
  const onButtonDown = (e: GamepadEvent) => {
    const button = e.detail?.button;
    if (button === GamepadButton.BUMPER_LEFT) show(step(views, view, -1));
    else if (button === GamepadButton.BUMPER_RIGHT) show(step(views, view, 1));
    // L2 und R2 kommen hier nur an, solange es kein Alphabet zum Springen gibt.
    else if (view === "tv" && sub === "mediathek" && (button === GamepadButton.TRIGGER_LEFT || button === GamepadButton.TRIGGER_RIGHT)) orderMedia();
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
      {view === "films" && !isStremioSub(sub) && films.error && <div className="hs-warn hs-under">{films.error}</div>}
      {view === "films" && isStremioSub(sub) && stremio.error && <div className="hs-warn hs-under">{stremio.error}</div>}
      {view === "tv" && sub !== "mediathek" && tv.error && <div className="hs-warn hs-under">{tv.error}</div>}
      {view === "tv" && sub === "mediathek" && mediathek.error && <div className="hs-warn hs-under">{mediathek.error}</div>}
    </>
  );
  const consoles = view === "consoles";
  const media = view === "tv" && sub === "mediathek";
  const recent = view === "recent";
  const discover = view === "films" && isStremioSub(sub) && sub !== "stremio";
  // Sonst rutschten die Konsolenspiele nachträglich zwischen die anderen.
  const early = isMixed(view) && !ready;
  if (consoles && shape === "wheel") return <Wheel apps={apps} start={memory.appid} onPick={onPick} onLayout={toggleShape} onButtonDown={onButtonDown} tabs={tabs} loading={readingConsoles} />;
  if (view === "tv" && !media && tvLayout === "guide") return <Guide sub={sub as TvSub} sort={sort} tabs={tabs} loading={tv.waiting} onLayout={toggleTvLayout} onButtonDown={onButtonDown} />;
  return (
    <Browse
      apps={early ? [] : apps}
      gridKey={`${view}-${media ? mediaSort : sort}-${sub}-${sub === "mediathek" ? mediathek.channel : ""}`}
      letters={!consoles && !recent && !(media && mediaSort === "recent") && !(discover && sort === "recent")}
      front={frontFor(view, media ? "recent" : sort, sub)}
      layout={consoles ? "grid" : view === "films" ? filmLayout : media ? mediaLayout : view === "tv" ? "grid" : layout}
      onLayout={consoles ? toggleShape : view === "films" ? toggleFilmLayout : media ? toggleMediaLayout : view === "tv" ? toggleTvLayout : toggleLayout}
      layoutLabel={consoles ? "Als Karussell" : view === "tv" && !media ? "Als Programm" : undefined}
      start={memory.appid}
      onPick={onPick}
      onSort={consoles || recent ? undefined : media ? orderMedia : toggleSort}
      sortLabel={media ? (mediaSort === "name" ? "Neueste zuerst" : "Von A bis Z") : undefined}
      onButtonDown={onButtonDown}
      hints={subs.length ? { [GamepadButton.SELECT]: view === "films" ? (stremio.set ? "Bereich wechseln" : "Filme oder Serien") : view === "tv" ? "Bereich wechseln" : "Store wechseln" } : undefined}
      stars={view !== "favorites"}
      loading={early || (view === "stores" && readingLaufzeit) || (consoles && readingConsoles) || (view === "films" && (isStremioSub(sub) ? stremio.waiting : films.waiting)) || (view === "tv" && (sub === "mediathek" ? mediathek.waiting : tv.waiting))}
      empty={recent ? "Noch nichts gespielt." : "Hier ist noch nichts."}
      ratio={consoles ? 1 : media ? 16 / 9 : view === "tv" ? 1.35 : undefined}
      tabs={tabs}
    />
  );
}
