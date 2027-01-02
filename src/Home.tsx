import { Focusable, GamepadButton, GamepadEvent } from "@decky/ui";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FaGamepad, FaYoutube } from "react-icons/fa";
import { SiNetflix } from "react-icons/si";

import { openApp, useApps } from "./apps";

import { Bar, bar } from "./Bar";
import { Browse, SHELVED, step, useLayout } from "./Browse";
import { FOCUSED } from "./common";
import { LAYOUT_LABELS } from "./Items";
import { FILM_SUBS, FilmSub, filmApps, loadFilms, useFilme } from "./filme";
import { consoleApps, loadConsoles, myRomApps, useKonsolen } from "./konsolen";
import { refresh as refreshLaufzeit, useLaufzeit } from "./laufzeit";
import { MEDIATHEK_CHANNELS, loadMediathek, mediathekApps, useMediathek } from "./mediathek";
import { MEDIA_SUBS, Senders, loadPage, pageOf, sendersOf, tallTiles, titleApps, useRubriken } from "./rubriken";
import { field, searchPlace } from "./search";
import { Titles } from "./Titles";
import { Guide } from "./Guide";
import { Shelves } from "./Shelves";
import { STREMIO_SUBS, WATCHING_SUB, isStremioSub, kindsOf, loadLists, loadStremio, nextKinds, openRow, stremioPlace, stremioRows, useStremio } from "./stremio";
import { Vitrine } from "./Vitrine";
import { Wheel } from "./Wheel";
import { App, Sort, Sub, VIEWS, ViewId, appsFor, byRecent, frontFor, launchers, pcSubs, startSubs } from "./steam";
import { Radio } from "./Radio";
import { TvSub, loadTv, tvApps, tvSubs, useTv } from "./tv";

const SHAPES = ["wheel", "vitrine", "grid"] as const;
/** „Weiterschauen“: Reihen untereinander oder ein Brett nach dem anderen. */
const WATCHING_SHAPES = ["rows", "regal"] as const;
const TV_SHAPES = ["guide", "grid"] as const;
/** Die Mediathek: Reihen mit großer Bühne oder alles von A bis Z. */
const MEDIA_SHAPES = ["rows", "az"] as const;
const RADIO_SHAPES = ["radio", "grid"] as const;
const RECENT_MAX = 30;
const REFRESH_MS = 5000;
const REFRESH_EMPTY_MS = 1000;

/** Bleibt erhalten, wenn man aus einem Spiel zur Startseite zurückkommt. */
const memory: { view: ViewId; sort: Sort; subs: Partial<Record<ViewId, Sub>>; appid?: number; channel: string; sender: Senders } = { view: "start", sort: "recent", subs: {}, channel: "", sender: "" };
const FIRST: Partial<Record<ViewId, Sub>> = { start: "recent", pc: "installed", films: WATCHING_SUB.id, media: "m-start" };
const subOf = (view: ViewId): Sub => memory.subs[view] ?? FIRST[view] ?? "all";

/** Angefangenes steht auch unter Start. */
const showsFilms = (view: ViewId, sub: Sub) => view === "films" || sub === WATCHING_SUB.id;

/** Welches Brett unter „Weiterschauen“ vorn ist und was darauf gewählt war. */
const boards: { row?: string; picks: Record<string, number> } = { picks: {} };

const watchingSubs = (namarr: boolean, stremio: boolean) => (namarr || stremio ? [WATCHING_SUB] : []);
/** Namarrs und Stremios Unterpunkte, je nachdem, was eingerichtet ist. */
const filmSubs = (namarr: boolean, stremio: boolean) => [...watchingSubs(namarr, stremio), ...(namarr ? FILM_SUBS : []), ...(stremio ? STREMIO_SUBS : [])];

function listFor(view: ViewId, sort: Sort, sub: Sub): App[] {
  if (isStremioSub(sub)) return [];
  const apps = appsFor(view, sort, sub);
  if (view === "consoles") return consoleApps();
  if (view === "films") return filmApps(sub as FilmSub, sort);
  if (view === "tv") return tvApps(sub as TvSub, sort);
  if (view === "radio") return tvApps("radio", sort);
  // Antworten ARD und ZDF nicht, bleibt das Verzeichnis von MediathekViewWeb.
  if (view === "media") return sub === "m-start" || !pageOf(sub).rows.length ? mediathekApps("name") : titleApps(sub, memory.sender);
  if (view === "pc") return apps;
  if (sub === "favorites") return [...apps, ...myRomApps(sub, sort === "recent")];
  return [...apps, ...myRomApps("recent", true)].sort(byRecent).slice(0, RECENT_MAX);
}

export function Home() {
  const [view, setView] = useState<ViewId>(memory.view);
  const [sort, setSort] = useState<Sort>(memory.sort);
  /** Von welchem Sender die Mediathek von A bis Z ist: im Verzeichnis einer von vielen, in den Bereichen ARD oder ZDF. */
  const [channel, setChannel] = useState(memory.channel);
  const [sender, setSender] = useState(memory.sender);
  const [wantedSub, setSub] = useState<Sub>(subOf(memory.view));
  const [apps, setApps] = useState<App[]>(() => listFor(memory.view, memory.sort, subOf(memory.view)));
  const [mixedLayout, toggleMixedLayout, nextMixedLayout] = useLayout("zuletzt", SHELVED);
  const [gameLayout, toggleGameLayout, nextGameLayout] = useLayout("start", SHELVED);
  const [filmLayout, toggleFilmLayout, nextFilmLayout] = useLayout("filme", SHELVED);
  const [watchingShape, toggleWatchingShape] = useLayout("weiter", WATCHING_SHAPES);
  const [boardRow, setBoardRow] = useState(boards.row);
  const [mediaLayout] = useLayout("mediathek");
  const [mediaShape, toggleMediaShape] = useLayout("mediathek-form", MEDIA_SHAPES);
  const [tvLayout, toggleTvLayout] = useLayout("tv", TV_SHAPES);
  const [radioShape, toggleRadioShape] = useLayout("radio", RADIO_SHAPES);
  const [shape, toggleShape] = useLayout("konsolen", SHAPES);
  const { entries, waiting: readingLaufzeit } = useLaufzeit();
  const { version, error, ready, waiting: readingConsoles } = useKonsolen();
  useApps();
  const films = useFilme();
  const tv = useTv();
  const mediathek = useMediathek();
  const rubriken = useRubriken();
  const stremio = useStremio();
  const views = VIEWS.filter((v) => (v.id !== "films" || films.set || stremio.set) && (v.id !== "tv" || tv.set) && (v.id !== "radio" || tv.radio));
  // Welche Unterpunkte es gibt, weiß man erst, wenn Namarr, Stremio und Laufzeit geantwortet haben.
  const offered = view === "films" ? filmSubs(films.set, stremio.set) : view === "pc" ? pcSubs() : view === "start" ? startSubs(watchingSubs(films.set, stremio.set)) : [];
  const sub = offered.length && !offered.some((x) => x.id === wantedSub) ? offered[0].id : wantedSub;
  memory.view = view;
  memory.sort = sort;
  memory.subs[view] = wantedSub;

  const [ownKinds, setKinds] = useState(stremioPlace.kinds);
  const shelves = isStremioSub(sub) ? sub : undefined;
  const discover = !!shelves && shelves !== WATCHING_SUB.id;
  const kinds = shelves ? kindsOf(shelves, ownKinds) : "all";
  const rows = useMemo(() => (shelves ? stremioRows(shelves, kinds) : []), [shelves, kinds, stremio.version, films.version]);
  useEffect(() => {
    if (discover) void loadLists();
  }, [discover, stremio.set]);

  // Nach einem Spiel frisch lesen; beim allerersten Mal genügt das Gemerkte, der Rest folgt von selbst.
  useEffect(() => {
    if (!ready || memory.view === "start") void loadConsoles(ready);
    const filming = showsFilms(memory.view, subOf(memory.view));
    void loadFilms(filming);
    void loadStremio(filming);
    void loadTv(memory.view === "tv" || memory.view === "radio");
    if (memory.view === "media") void loadPage(subOf("media"));
    searchPlace.media = false;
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
  }, [view, sort, channel, sender, rubriken, sub, entries, version, films.version, stremio.version, tv.version, mediathek.version, apps.length === 0]);

  const show = useCallback((v: ViewId, next: Sub = subOf(v), follow = false) => {
    bar.held = follow;
    memory.appid = undefined;
    setApps(listFor(v, memory.sort, next));
    setView(v);
    setSub(next);
    if (v === "pc") refreshLaufzeit().catch((e) => console.error("[heimspiel]", e));
    if (showsFilms(v, next)) {
      void loadFilms();
      void loadStremio();
    }
    if (v === "tv" || v === "radio") void loadTv();
    if (v === "media") void loadPage(next);
    if (v === "consoles" || v === "start") void loadConsoles();
  }, []);
  const toggleSort = useCallback(() => {
    memory.appid = undefined;
    setSort((s) => (s === "recent" ? "name" : "recent"));
  }, []);
  const onPick = useCallback((appid: number) => void (memory.appid = appid), []);
  const subs = view === "start" || view === "pc" || view === "films" ? offered : view === "tv" ? tvSubs() : view === "media" ? MEDIA_SUBS : [];
  const onButtonDown = (e: GamepadEvent) => {
    const button = e.detail?.button;
    if (button === GamepadButton.BUMPER_LEFT) show(step(views, view, -1));
    else if (button === GamepadButton.BUMPER_RIGHT) show(step(views, view, 1));
    // Aus der Mitte einer langen Liste wäre der Weg nach oben zur Auswahl weit.
    else if (subs.length && button === GamepadButton.SELECT) show(view, step<Sub>(subs as { id: Sub }[], sub, 1));
  };

  const page = pageOf(sub);
  // Ohne Antwort der Sender bleibt das Verzeichnis.
  const azShown = view === "media" && (mediaShape === "az" || (!page.rows.length && !page.waiting));
  const directory = sub === "m-start" || !page.rows.length;
  useEffect(() => {
    if (azShown && directory) void loadMediathek(true, memory.channel);
  }, [azShown, directory]);
  const channelAt = MEDIATHEK_CHANNELS.findIndex((c) => c.id === channel);
  const senders = sendersOf(sub);
  // Was in einem anderen Bereich gewählt war, gibt es hier vielleicht nicht.
  const senderAt = Math.max(
    0,
    senders.findIndex((s) => s.id === sender),
  );
  const nextSender = () => {
    memory.appid = undefined;
    if (directory) {
      memory.channel = MEDIATHEK_CHANNELS[(channelAt + 1) % MEDIATHEK_CHANNELS.length].id;
      setChannel(memory.channel);
      void loadMediathek(true, memory.channel);
    } else setSender((memory.sender = senders[(senderAt + 1) % senders.length].id));
  };
  const searchMedia = () => {
    searchPlace.media = true;
    field.set("");
    field.open();
  };

  const tabs = (
    <>
      <Bar views={views} view={view} subs={subs} sub={sub} onShow={show} subsClass={azShown ? "hs-mfilters" : ""}>
        {launchers().map(({ app, kind }) => (
          <Focusable key={app.appid} className={`hs-app hs-${kind}`} focusClassName={FOCUSED} noFocusRing onActivate={() => void openApp(app)} onOKActionDescription="Öffnen">
            <i>{kind === "laufzeit" ? <FaGamepad /> : kind === "youtube" ? <FaYoutube /> : kind === "netflix" ? <SiNetflix /> : kind === "prime" ? <b>prime</b> : "ES"}</i>
            <span>{app.display_name} öffnen</span>
          </Focusable>
        ))}
      </Bar>
      {view === "consoles" && error && <div className="hs-warn">{error}</div>}
      {view === "films" && !isStremioSub(sub) && films.error && <div className="hs-warn hs-under">{films.error}</div>}
      {shelves && (stremio.error || (discover ? stremio.listsError : films.error)) && <div className="hs-warn hs-under">{stremio.error ?? (discover ? stremio.listsError : films.error)}</div>}
      {(view === "tv" || view === "radio") && tv.error && <div className="hs-warn hs-under">{tv.error}</div>}
      {azShown && directory && mediathek.error && <div className="hs-warn hs-under">{mediathek.error}</div>}
    </>
  );
  const consoles = view === "consoles";
  const media = view === "media";
  const mixed = view === "start";
  const recent = mixed && sub === "recent";
  // Sonst rutschten die Konsolenspiele nachträglich zwischen die anderen.
  const early = mixed && !ready;
  if (consoles && shape === "wheel") return <Wheel apps={apps} start={memory.appid} onPick={onPick} onLayout={toggleShape} onButtonDown={onButtonDown} tabs={tabs} loading={readingConsoles} />;
  if (consoles && shape === "vitrine") return <Vitrine apps={apps} start={memory.appid} onPick={onPick} onLayout={toggleShape} onFail={toggleShape} onButtonDown={onButtonDown} tabs={tabs} />;
  const radio = view === "radio";
  if (radio && radioShape === "radio") return <Radio tabs={tabs} onLayout={toggleRadioShape} onButtonDown={onButtonDown} />;
  if (view === "tv" && tvLayout === "guide") return <Guide sub={sub as TvSub} sort={sort} tabs={tabs} loading={tv.waiting} onLayout={toggleTvLayout} onButtonDown={onButtonDown} />;
  if (media && !azShown)
    return (
      <Titles
        area={sub}
        rows={page.rows}
        from="home"
        tabs={tabs}
        onButtonDown={onButtonDown}
        hints={{ [GamepadButton.SELECT]: "Bereich wechseln" }}
        onSearch={searchMedia}
        onLayout={toggleMediaShape}
        layoutLabel="Von A bis Z"
        loading={page.waiting}
        empty="Hier ist gerade nichts."
      />
    );
  if (shelves) {
    const toggleKinds = () => setKinds((stremioPlace.kinds = nextKinds(ownKinds)));
    if (!discover && watchingShape === "regal" && rows.length) {
      const at = Math.max(
        0,
        rows.findIndex((r) => r.id === boardRow),
      );
      const row = rows[at];
      const turn = (dir: number) => {
        const next = rows[at + dir];
        if (next) setBoardRow((boards.row = next.id));
        return !!next;
      };
      return (
        <Browse
          apps={row.apps}
          gridKey={`${sub}-${kinds}-${row.id}`}
          layout="regal"
          board
          onBoard={turn}
          onLayout={toggleWatchingShape}
          layoutLabel="Als Reihen"
          start={boards.picks[row.id]}
          onPick={(appid) => void (boards.picks[row.id] = appid)}
          onSort={toggleKinds}
          sortLabel="Filme oder Serien"
          onButtonDown={onButtonDown}
          hints={{ [GamepadButton.SELECT]: "Bereich wechseln" }}
          tabs={
            <>
              {tabs}
              <div className="hs-boards">
                {rows.map((r) => (
                  <span key={r.id} className={r === row ? "hs-on" : ""}>
                    {r.title}
                  </span>
                ))}
              </div>
            </>
          }
          empty="Noch nichts angefangen."
          home
        />
      );
    }
    return (
      <Shelves
        area={shelves}
        rows={rows}
        kinds={kinds}
        onKinds={discover ? undefined : toggleKinds}
        onLayout={discover ? undefined : toggleWatchingShape}
        layoutLabel="Als Regal"
        onOpen={(row) => openRow(row, kinds)}
        onButtonDown={onButtonDown}
        hints={{ [GamepadButton.SELECT]: "Bereich wechseln" }}
        tabs={tabs}
        loading={discover ? stremio.listsWaiting : films.waiting || stremio.waiting}
        empty={discover ? "Hier ist noch nichts." : "Noch nichts angefangen."}
      />
    );
  }
  return (
    <Browse
      apps={early ? [] : apps}
      gridKey={`${view}-${media ? (directory ? channel : sender) : sort}-${sub}`}
      letters={!consoles && !recent}
      front={frontFor(view, media ? "recent" : sort, sub)}
      layout={consoles ? "grid" : view === "films" ? filmLayout : media ? mediaLayout : view === "tv" || radio ? "grid" : mixed ? mixedLayout : gameLayout}
      onLayout={consoles ? toggleShape : view === "films" ? toggleFilmLayout : media ? toggleMediaShape : radio ? toggleRadioShape : view === "tv" ? toggleTvLayout : mixed ? toggleMixedLayout : toggleGameLayout}
      layoutLabel={consoles ? "Als Karussell" : radio ? "Als Radio" : view === "tv" ? "Als Programm" : view === "films" ? LAYOUT_LABELS[nextFilmLayout] : media ? "Als Reihen" : LAYOUT_LABELS[mixed ? nextMixedLayout : nextGameLayout]}
      start={memory.appid}
      onPick={onPick}
      onSort={consoles || recent ? undefined : media ? nextSender : toggleSort}
      sortLabel={media ? (directory ? MEDIATHEK_CHANNELS[channelAt].label : senders[senderAt].label).replace(/^Alle$/, "Alle Sender") : undefined}
      onButtonDown={onButtonDown}
      hints={subs.length ? { [GamepadButton.SELECT]: view === "films" ? (stremio.set ? "Bereich wechseln" : "Filme oder Serien") : view === "tv" || mixed || media ? "Bereich wechseln" : "Auswahl wechseln" } : undefined}
      stars={!mixed || recent}
      mixed={mixed}
      loading={
        early ||
        (view === "pc" && sub !== "installed" && sub !== "steam" && readingLaufzeit) ||
        (consoles && readingConsoles) ||
        (view === "films" && films.waiting) ||
        ((view === "tv" || radio) && tv.waiting) ||
        (media && directory && mediathek.waiting)
      }
      empty={recent ? "Noch nichts gespielt." : "Hier ist noch nichts."}
      ratio={consoles ? 1 : media ? (!directory && tallTiles(sub) ? 3 / 4 : 16 / 9) : view === "tv" || radio ? 1.35 : undefined}
      tabs={tabs}
      board={recent}
      home
    />
  );
}
