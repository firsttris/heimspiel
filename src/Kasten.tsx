// Der Kasten rechts neben der offenen Hülle: Trailer, Titel, Kritiken, Beschreibung und die Knöpfe.
import { Router } from "@decky/ui";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { Art, FOCUSED } from "./common";
import { Ratings, TrailerVideo } from "./GamePage";
import { Knoepfe } from "./Knoepfe";
import { mediaBase } from "./konsolen";
import type { About, Knopf } from "./Regal";
import { Screen } from "./Side";

/** Mehr Zeilen braucht neben dem Trailer niemand, weniger lohnen sich nicht. */
const [MOST_LINES, LEAST_LINES] = [5, 2];
const SECONDS_PER_LINE = 3.2;

/** Die Adresse auf diesem Gerät; py/trailer.py holt den Trailer dort bei der ersten Frage ab. */
const trailerUrl = async (youtube: string) => `${await mediaBase()}/trailer/${new URL(youtube).searchParams.get("v")}`;
/** Lädt den Trailer schon, während die Hülle noch zu ist. */
export async function fetchTrailer(youtube: string) {
  const stop = new AbortController();
  await fetch(await trailerUrl(youtube), { signal: stop.signal });
  stop.abort();
}
/** Ein Trailer von YouTube; bis er da ist, bleibt zu sehen, was dahinter liegt. */
export function FilmTrailer({ youtube, muted, onFail, onEnd }: { youtube: string; muted?: boolean; onFail?: () => void; onEnd?: () => void }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    trailerUrl(youtube).then(setUrl, (e) => console.error("[heimspiel] Trailer", e));
  }, [youtube]);
  return url ? <TrailerVideo url={url} direct muted={muted} onFail={onFail} onEnd={onEnd} /> : null;
}

/** Die Beschreibung bekommt, was übrig bleibt. Ist sie länger, läuft sie langsam durch; ist gar kein Platz, steht sie nur auf der Detailseite. */
function useRoom(key: string) {
  const box = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    const view = el?.ownerDocument.defaultView as (Window & typeof globalThis) | null | undefined;
    if (!el || !view) return;
    const fit = () => {
      const words = text.current;
      el.classList.remove("hs-low");
      if (words) words.style.display = "none";
      el.style.height = "100vh";
      const most = el.clientHeight;
      el.style.height = "";
      // So hoch wäre er mit allem außer der Beschreibung.
      const last = el.lastElementChild as HTMLElement;
      const needs = () => last.offsetTop + last.offsetHeight + Number.parseFloat(view.getComputedStyle(el).paddingBottom);
      el.classList.toggle("hs-low", needs() > most + 1);
      const left = most - needs();
      if (!words) return;
      words.style.display = "";
      words.classList.remove("hs-runs");
      const inner = words.firstElementChild as HTMLElement;
      const look = view.getComputedStyle(words);
      const line = Number.parseFloat(view.getComputedStyle(inner).lineHeight);
      const all = Math.round(inner.offsetHeight / line);
      const lines = Math.min(MOST_LINES, all, Math.floor((left - Number.parseFloat(look.marginTop)) / line));
      if (lines < Math.min(all, LEAST_LINES)) return void (words.style.display = "none");
      words.style.height = `${lines * line}px`;
      words.style.setProperty("--hs-far", `${(lines - all) * line}px`);
      words.style.setProperty("--hs-long", `${(all - lines) * SECONDS_PER_LINE + 6}s`);
      words.classList.toggle("hs-runs", all > lines);
    };
    fit();
    const watch = new view.ResizeObserver(([e]) => {
      const wide = String(Math.round(e.contentRect.width));
      if (el.dataset.wide === wide) return;
      el.dataset.wide = wide;
      fit();
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [key]);
  return { box, text };
}

interface Props {
  about: About;
  left: string;
  right: string;
  /** Aus einer Pappschachtel kommt erst das Modul. */
  late: boolean;
  row: Knopf[];
  chosen?: number;
  /** Das Bild über den Knöpfen ist gewählt. */
  onScreen: boolean;
  /** Steht die Beschreibung schon in der Hülle, fehlt sie hier. */
  silent: boolean;
  main: boolean;
  playing: boolean;
  /** Ob der Trailer im Kasten laufen soll. */
  rolls: boolean;
  onPick: (b?: Knopf) => void;
}
export function Kasten({ about, left, right, late, row, chosen, onScreen, silent, main, playing, rolls, onPick }: Props) {
  const { info, trailer } = about;
  const words = silent ? "" : about.text;
  const { box, text } = useRoom([about.title, about.episode, about.status, words, about.ratings.length, info?.devices.length, info?.square].join("|"));
  const moving = rolls && !Router.MainRunningApp;
  return (
    <div ref={box} className={`hs-rside ${late ? "hs-late" : ""}`} style={{ left, right }}>
      <div className={`hs-rpic ${info?.square ? "hs-square" : ""} ${onScreen ? FOCUSED : ""}`} onClick={() => onPick(about.screen)} key={info ? "info" : about.pictures[0]}>
        {info && (info.trailers.length || info.shots.length) && moving ? <Screen info={info} /> : <Art urls={about.pictures} />}
        {!info && trailer && moving && (
          <div className="hs-screen hs-over" key={trailer}>
            <FilmTrailer youtube={trailer} muted />
          </div>
        )}
        {about.screen?.run && (
          <b className="hs-rplay">
            {"▶  "}
            {about.screen.label}
          </b>
        )}
      </div>
      <div className="hs-title">{about.title}</div>
      {about.episode && <div className="hs-episode">{about.episode}</div>}
      <div className="hs-meta">{about.status}</div>
      {about.ratings.length > 0 && (
        <div className="hs-critics">
          {about.ratings.map((r) => (
            <div key={r.source}>
              <b>
                {r.value} <small>{r.of}</small>
              </b>
              <span>
                <i style={{ background: r.color }} />
                {r.source}
              </span>
              <em>{r.by}</em>
            </div>
          ))}
        </div>
      )}
      {info && <Ratings info={info} />}
      {!!info?.devices.length && (
        <div className="hs-ratings">
          {info.devices.map((d) => (
            <span key={d.name} className={`hs-${d.grade}`}>
              <b>{d.verdict}</b>
              {d.name}
            </span>
          ))}
        </div>
      )}
      {words && (
        <div ref={text} className="hs-rtext">
          <div>{words}</div>
        </div>
      )}
      <Knoepfe row={row} chosen={chosen} main={main} playing={playing} onPick={onPick} />
    </div>
  );
}
