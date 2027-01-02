import { Focusable } from "@decky/ui";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Browse, useLayout } from "./Browse";
import { FOCUSED } from "./common";
import { loadFilms, useFilme } from "./filme";
import { loadConsoles, useKonsolen } from "./konsolen";
import { TitleRow, searchTitles } from "./rubriken";
import { Hits, field, pastSearches, remember, search, searchPlace, shopTile } from "./search";
import { loadStremio } from "./stremio";
import { CSS } from "./styles";
import { Titles, forget } from "./Titles";

/** Bleibt erhalten, wenn man aus einem Treffer zurückkommt. */
const memory: { hits: Hits; films?: number; appid?: number } = { hits: { text: "", apps: [], count: 0 } };

/** So lange nach dem letzten Buchstaben fragen wir die Sender. */
const ASK_MS = 450;
const mediaMemory: { text: string; rows: TitleRow[] } = { text: "", rows: [] };

/** Die Suche der Mediathek: Sendungen, Filme und Folgen in eigenen Reihen. */
function MediaSearch() {
  const [text, setText] = useState(field.get);
  const [found, setFound] = useState(mediaMemory);
  const [error, setError] = useState<string>();
  const [typing, setTyping] = useState(() => mediaMemory.text !== field.get() || !mediaMemory.text);
  useEffect(() => field.onChange(() => (setTyping(true), setText(field.get()))), []);
  useEffect(() => field.onEnter(() => (remember(field.get()), setTyping(false))), []);
  const term = text.trim();
  useEffect(() => {
    if (term.length < 2 || mediaMemory.text === term) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      searchTitles(term).then(
        (rows) => {
          if (!alive) return;
          forget("m-suche");
          setError(undefined);
          setFound(Object.assign(mediaMemory, { text: term, rows }) && { text: term, rows });
        },
        (e) => alive && setError(e instanceof Error ? e.message : String(e)),
      );
    }, ASK_MS);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [term]);
  const fresh = found.text === term;
  return (
    <Titles
      area="m-suche"
      rows={term.length < 2 ? [] : found.rows}
      from="search"
      quiet={typing}
      loading={term.length > 1 && !fresh && !error}
      empty={error ?? (term.length < 2 ? "Suche in allen Mediatheken" : `Nichts gefunden für „${term}“`)}
    />
  );
}

/** Ersetzt Steams Suchergebnisse; getippt wird weiter in Steams Suchfeld oben. */
export function SearchPage() {
  return searchPlace.media ? <MediaSearch /> : <EverySearch />;
}

function EverySearch() {
  const [text, setText] = useState(field.get);
  const [hits, setHits] = useState(memory.hits);
  // Erst mit dem Fokus auf einem Treffer kommt das große Bild; bis dahin verdeckt die Tastatur die untere Hälfte.
  const [typing, setTyping] = useState(() => memory.appid === undefined || memory.hits.text !== field.get());
  /** Die Eingabetaste holt den Fokus zu den Treffern. */
  const [entered, setEntered] = useState(0);
  const [layout, toggleLayout] = useLayout("suche");
  const { ready } = useKonsolen();
  const { count: films } = useFilme();

  useEffect(() => {
    if (!ready) void loadConsoles(false);
    void loadFilms(false);
    void loadStremio(false);
  }, []);
  useEffect(
    () =>
      field.onChange(() => {
        memory.appid = undefined;
        setTyping(true);
        setText(field.get());
      }),
    [],
  );
  useEffect(() => field.onEnter(() => (remember(field.get()), setTyping(false), setEntered((n) => n + 1))), []);
  useEffect(() => {
    // Kommt die Filmliste erst während der Suche, gehört sie noch dazu.
    if (memory.hits.text === text && memory.films === films) return;
    let alive = true;
    search(text).then(
      (next) => alive && ((memory.films = films), setHits((memory.hits = next))),
      (e) => console.error("[heimspiel] Suche", e),
    );
    return () => {
      alive = false;
    };
  }, [text, films]);

  const onPick = useCallback((appid: number) => {
    if (memory.appid === undefined) remember(memory.hits.text);
    memory.appid = appid;
    setTyping(false);
  }, []);
  const term = hits.text.trim();
  const apps = useMemo(() => (term ? [...hits.apps, shopTile(term)] : []), [hits]);
  const past = pastSearches();

  if (!text.trim())
    return (
      <div className="hs-root">
        <style>{CSS}</style>
        <div className="hs-empty" style={{ top: "13vh" }}>
          {past.length ? "Zuletzt gesucht" : "Suche in Steam, Stores, Konsolen und Filmen"}
          <Focusable className="hs-past" flow-children="row">
            {past.map((p) => (
              <Focusable key={p} className="hs-btn" focusClassName={FOCUSED} noFocusRing onActivate={() => field.set(p)}>
                {p}
              </Focusable>
            ))}
          </Focusable>
        </div>
      </div>
    );
  return (
    <Browse
      apps={apps}
      gridKey={`${hits.text}-${entered}`}
      typing={typing}
      layout={layout}
      onLayout={toggleLayout}
      start={memory.appid}
      onPick={onPick}
      onButtonDown={() => {}}
      loading={hits.text !== text}
      empty=""
      tabs={
        <div className="hs-subs">
          <span className="hs-hint">{hits.error ?? `${hits.count.toLocaleString("de-DE")} Treffer für „${term}“`}</span>
        </div>
      }
    />
  );
}
