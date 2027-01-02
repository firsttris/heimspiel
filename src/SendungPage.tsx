import { Focusable, GamepadButton, GamepadEvent, Navigation } from "@decky/ui";
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";

import { FOCUSED } from "./common";
import { Series, Title, aboutOf, isMarked, loadAbout, loadSeries, openTitle, rubrikPlace, seriesOf, setSeen, standOf, toggleMark, useRubriken } from "./rubriken";
import { picture } from "./mediathek";
import { Backdrop, Episodes, Stage } from "./Titles";
import { CSS } from "./styles";

/** Für die Rückkehr aus einer Folge. */
const memory: { ref?: string; season?: number; id?: string } = {};
const ABOUT_DELAY_MS = 350;

const seasonsOf = (s: Series) => (s.story ? [...new Set(s.episodes.map((e) => e.season))] : []);

/** Wo es weitergeht: das zuletzt Angefangene, sonst die Folge nach der letzten gesehenen. */
function nextUp({ story, episodes }: Series): Title | undefined {
  const begun = episodes.filter((e) => standOf(e)).sort((a, b) => standOf(b)!.last - standOf(a)!.last)[0];
  if (!begun) return episodes[0];
  if (!standOf(begun)!.seen) return begun;
  if (!story) return episodes.find((e) => !standOf(e)?.seen) ?? episodes[0];
  return episodes[episodes.indexOf(begun) + 1] ?? begun;
}

/** Eine Sendung: oben, worum es geht, darunter die Staffeln und ihre Folgen mit Bild. */
export function SendungPage() {
  const show = rubrikPlace.series;
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [error, setError] = useState<string>();
  useRubriken();
  const nav = useRef<any>(null);
  const root = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState(16 / 9);
  useLayoutEffect(() => {
    const view = root.current?.ownerDocument.defaultView;
    if (view) setRatio(view.innerWidth / view.innerHeight);
  }, []);
  const series = show && seriesOf(show.ref);

  useEffect(() => {
    if (!show) return Navigation.NavigateBack();
    if (memory.ref !== show.ref) Object.assign(memory, { ref: show.ref, season: undefined, id: undefined });
    let alive = true;
    loadSeries(show.ref).catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    void loadAbout(show);
    return () => {
      alive = false;
    };
  }, []);

  // Beim ersten Öffnen dort, wo es weitergeht; danach bleibt die Auswahl, wie sie war.
  if (series && memory.ref === show.ref && !series.episodes.some((e) => e.id === memory.id)) {
    const first = nextUp(series);
    memory.id = first?.id;
    memory.season = first?.season;
  }
  const seasons = series ? seasonsOf(series) : [];
  const listOf = () => (series ? (series.story ? series.episodes.filter((e) => e.season === memory.season) : series.episodes) : []);
  const titles = listOf();
  const at = Math.max(
    0,
    titles.findIndex((e) => e.id === memory.id),
  );
  const episode: Title | undefined = titles[at];

  const ready = !!episode;
  useEffect(() => {
    const timers = [0, 40, 160].map((ms) => window.setTimeout(() => nav.current?.TakeFocus?.(), ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [ready]);
  useEffect(() => {
    if (!episode || episode.text) return;
    const ask = window.setTimeout(() => void loadAbout(episode), ABOUT_DELAY_MS);
    return () => window.clearTimeout(ask);
  }, [episode?.id]);

  if (!show) return null;
  const now = () => {
    const list = listOf();
    return {
      list,
      i: Math.max(
        0,
        list.findIndex((e) => e.id === memory.id),
      ),
    };
  };
  const go = (dir: number) => {
    const { list, i } = now();
    memory.id = list[Math.max(0, Math.min(list.length - 1, i + dir))]?.id;
    redraw();
  };
  const turn = (dir: number) => {
    const next = seasons[seasons.indexOf(memory.season ?? 0) + dir];
    if (next === undefined || !series) return;
    memory.season = next;
    memory.id = series.episodes.find((e) => e.season === next)?.id;
    redraw();
  };
  const onDirection = (e: GamepadEvent) => {
    const button = e.detail?.button;
    if (button === GamepadButton.DIR_LEFT) go(-1);
    else if (button === GamepadButton.DIR_RIGHT) go(1);
    else if (button !== GamepadButton.DIR_UP && button !== GamepadButton.DIR_DOWN) return;
    e.preventDefault();
    e.stopPropagation();
  };
  const buttonDown = (e: GamepadEvent) => {
    const button = e.detail?.button;
    if (button === GamepadButton.BUMPER_LEFT) turn(-1);
    else if (button === GamepadButton.BUMPER_RIGHT) turn(1);
    else if (button === GamepadButton.TRIGGER_LEFT) go(-3);
    else if (button === GamepadButton.TRIGGER_RIGHT) go(3);
  };
  const stand = episode && standOf(episode);
  const about = { ...show, ...(series?.title ?? {}), text: series?.title.text || show.text, title: show.title || series?.title.title || "", line: show.line || series?.title.line || "", seasons: seasons.filter((s) => s > 0).length };
  const count = series?.episodes.length ?? 0;
  return (
    <div className="hs-root hs-titles hs-sendung" ref={root}>
      <style>{CSS}</style>
      <Backdrop url={picture(about.picture || show.picture || show.tile)} />
      <Focusable className="hs-content" flow-children="column" onButtonDown={buttonDown} actionDescriptionMap={seasons.length > 1 ? { [GamepadButton.BUMPER_RIGHT]: "Staffel" } : { [GamepadButton.TRIGGER_RIGHT]: "Blättern" }}>
        <Stage title={about} kicker="" word={series && !series.story ? "Sendung" : "Serie"}>
          {seasons.length > 1 && (
            <div className="hs-seasons">
              <span className="hs-key">L1</span>
              {seasons.map((s) => (
                <span key={s} className={s === memory.season ? "hs-on" : ""}>
                  {s ? `Staffel ${s}` : "Extras"}
                </span>
              ))}
              <span className="hs-key">R1</span>
            </div>
          )}
          {series && seasons.length <= 1 && count > 0 && (
            <div className="hs-seasons">
              <em>
                {count === 1 ? "1 Video" : `${count} Folgen`}
                {series.story ? "" : "  ·  Neueste zuerst"}
              </em>
            </div>
          )}
        </Stage>
        {!episode && (
          <div className={`hs-empty ${series || error ? "" : "hs-pulse"}`} style={{ top: "62vh" }}>
            {error ?? (series ? "Gerade gibt es hier keine Folgen." : "Wird geladen …")}
          </div>
        )}
        <Focusable
          className="hs-tstack"
          focusClassName={FOCUSED}
          noFocusRing
          onActivate={() => episode && openTitle(now().list[now().i], "series")}
          onOKActionDescription={stand && !stand.seen ? "Weiterschauen" : "Abspielen"}
          onSecondaryButton={() => void toggleMark(about)}
          onSecondaryActionDescription={isMarked(show.ref) ? "Nicht mehr merken" : "Merken"}
          onOptionsButton={episode ? () => void setSeen(now().list[now().i], !stand?.seen) : undefined}
          onOptionsActionDescription={episode && (stand?.seen ? "Nicht gesehen" : "Gesehen")}
          onGamepadDirection={onDirection}
          {...({ navRef: nav } as any)}
        >
          <Episodes titles={titles} at={at} ratio={ratio} />
          {episode && <p className="hs-eptext">{episode.text || aboutText(episode)}</p>}
        </Focusable>
      </Focusable>
    </div>
  );
}

const aboutText = (t: Title) => aboutOf(t)?.text ?? "";
