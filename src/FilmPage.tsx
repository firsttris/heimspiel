import { Focusable, GamepadButton, GamepadEvent, Navigation } from "@decky/ui";
import { useEffect, useMemo, useRef, useState } from "react";

import { Art, Btn, FOCUSED, Lines } from "./common";
import { step } from "./Browse";
import { Details, Episode, File, Stand, backdrops, clock, fileFacts, fileLabel, filmDetails, filmPlace, filmStatus, isFilmRunning, loadFilms, minutes, playFilm, standOf, standsOf, stills, titleOf, useFilme } from "./filme";
import { CSS } from "./styles";

const REFRESH_MS = 1500;

const seasonName = (n: number) => (n === 0 ? "Extras" : `Staffel ${n}`);
const episodeName = (e: Episode) => `${e.episode}. ${e.title ?? `Folge ${e.episode}`}`;
const standOfEpisode = (e: Episode): Stand | undefined => e.files.map((f) => standOf(f.id)).filter((s) => !!s).sort((a, b) => b.last - a.last)[0];

/** Die angefangene Folge, nach einer gesehenen die nächste, sonst die erste. */
function nextEpisode(all: Episode[], title: number): Episode | undefined {
  const regular = all.filter((e) => e.season > 0);
  const last = standsOf(title)[0];
  const at = last ? all.findIndex((e) => e.files.some((f) => f.id === last.file)) : -1;
  if (at < 0) return regular[0] ?? all[0];
  return last.seen ? (all[at + 1] ?? all[at]) : all[at];
}
/** Bei mehreren Dateien die angefangene, sonst die erste. */
const fileOf = (files: File[]) => files.find((f) => standOf(f.id) && !standOf(f.id)!.seen) ?? files[0];

const Bar = ({ stand }: { stand?: Stand }) => (stand && !stand.seen ? <div className="hs-bar hs-stand"><i style={{ width: `${(100 * stand.position) / stand.duration}%` }} /></div> : null);

function FilmDetail({ id }: { id: number }) {
  const [details, setDetails] = useState<Details>();
  const [error, setError] = useState<string>();
  const [season, setSeason] = useState<number>();
  const [picked, setPicked] = useState<number>();
  const [starting, setStarting] = useState(false);
  const [, tick] = useState(0);
  const { version } = useFilme();
  const root = useRef<HTMLDivElement>(null);
  const start = useRef<any>(null);
  const title = details ?? titleOf(id);

  useEffect(() => {
    let alive = true;
    filmDetails(id).then((d) => alive && setDetails(d), (e) => alive && setError(e instanceof Error ? e.message : String(e)));
    void loadFilms(false);
    const timer = window.setInterval(() => tick((n) => n + 1), REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [id]);

  const seasons = useMemo(() => details?.seasons?.map((s) => ({ id: s.season, episodes: s.episodes })) ?? [], [details]);
  const all = useMemo(() => seasons.flatMap((s) => s.episodes), [seasons]);
  const next = useMemo(() => nextEpisode(all, id), [all, version]);
  const shown = seasons.find((s) => s.id === (season ?? next?.season)) ?? seasons[0];
  const episode = picked === undefined ? undefined : shown?.episodes[picked];

  useEffect(() => {
    const timer = window.setTimeout(() => start.current?.TakeFocus?.(), 40);
    return () => window.clearTimeout(timer);
  }, [!details]);
  useEffect(() => {
    const el = root.current;
    const observer = new MutationObserver(() => {
      const f = el?.querySelector<HTMLElement>(`.${FOCUSED}`);
      if (!f) return;
      const at = f.dataset.episode;
      setPicked(at === undefined ? undefined : Number(at));
      const strip = at !== undefined && f.parentElement;
      if (strip) strip.scrollTo({ left: f.offsetLeft - strip.offsetLeft - (strip.clientWidth - f.clientWidth) / 2, behavior: "smooth" });
    });
    if (el) observer.observe(el, { subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  if (!title) return <div className="hs-root"><style>{CSS}</style><div className="hs-empty">{error ?? ""}</div></div>;

  const play = async (file: File | undefined, e?: Episode, again = false) => {
    if (!file || starting) return;
    setStarting(true);
    const name = e ? `${title.title}  ·  ${e.season ? `S${e.season} F${e.episode}` : "Extra"}${e.title ? `  ${e.title}` : ""}` : `${title.title}${title.year ? ` (${title.year})` : ""}`;
    await playFilm(title, file, name, again);
    window.setTimeout(() => setStarting(false), 5000);
  };
  const files = next?.files ?? details?.files ?? [];
  const file = fileOf(files);
  const stand = file && standOf(file.id);
  const resume = stand && !stand.seen;
  const which = next ? (next.season ? `S${next.season} F${next.episode}` : episodeName(next)) : "";
  const label = starting ? "Startet …" : file && isFilmRunning(file.id) ? "Fortsetzen" : [resume ? "Weiterschauen" : next ? "Abspielen" : "Film abspielen", which].filter(Boolean).join("  ");
  const about = episode ?? undefined;
  const text = about ? about.overview : details?.overview;
  const aboutStand = about && standOfEpisode(about);
  const meta = about
    ? [seasonName(about.season), about.airDate && new Date(`${about.airDate}T12:00`).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" }), about.runtime && minutes(about.runtime), aboutStand?.seen ? "Gesehen" : aboutStand && `bei ${clock(aboutStand.position)}`].filter(Boolean).join("  ·  ")
    : [filmStatus(title), resume && !next ? `bei ${clock(stand.position)} von ${clock(stand.duration)}` : stand?.seen && !next ? "Gesehen" : ""].filter(Boolean).join("  ·  ");
  const onButtonDown = (e: GamepadEvent) => {
    const dir = e.detail?.button === GamepadButton.BUMPER_LEFT ? -1 : e.detail?.button === GamepadButton.BUMPER_RIGHT ? 1 : 0;
    if (!dir || seasons.length < 2 || !shown) return;
    setSeason(step(seasons, shown.id, dir));
    setPicked(undefined);
    start.current?.TakeFocus?.();
  };

  return (
    <div className="hs-root hs-detail" ref={root}>
      <style>{CSS}</style>
      <div className="hs-back">
        <div className="hs-full"><Art urls={backdrops(title)} fallback={title.poster ? <img className="hs-blur" src={title.poster} /> : null} /></div>
        {about && stills(about).length > 0 && <div className="hs-full" key={about.still}><Art urls={backdropOf(about)} /></div>}
        <div className="hs-dshade" />
      </div>
      <Focusable className="hs-scroll" flow-children="column" onButtonDown={onButtonDown}>
        <Focusable className="hs-fold" flow-children="column">
          <div className="hs-dhead">
            <div className="hs-title">{title.title}</div>
            {about && <div className="hs-episode">{episodeName(about)}</div>}
            <div className="hs-meta">{meta}</div>
            {!details && !error && <Lines />}
            {error && <div className="hs-error">{error}</div>}
            {text && <div className="hs-text">{text}</div>}
          </div>
          <Focusable className="hs-buttons" flow-children="row" {...({ navRef: start } as any)}>
            <Btn main first onActivate={() => void play(file, next)}><span className={starting ? "hs-pulse" : ""}>{label}</span></Btn>
            {resume && <Btn onActivate={() => void play(file, next, true)}>Von vorn</Btn>}
            {files.length > 1 && files.filter((f) => f !== file).map((f) => <Btn key={f.id} onActivate={() => void play(f, next)}>{fileLabel(f) || "Andere Fassung"}</Btn>)}
          </Focusable>
          {shown && (
            <div className="hs-season">
              {seasons.length > 1 && <span className="hs-key">L1</span>}
              <b>{seasonName(shown.id)}</b>
              {seasons.length > 1 && <span className="hs-key">R1</span>}
              <span className="hs-hint">{shown.episodes.length === 1 ? "1 Folge" : `${shown.episodes.length} Folgen`}</span>
            </div>
          )}
          <Focusable className="hs-lower" flow-children="row">
            {!shown && file && <div className="hs-panel hs-tech"><dl>{fileFacts(file).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>}
            {shown && (
              <Focusable className="hs-shots" flow-children="row" key={shown.id}>
                {shown.episodes.map((e, i) => (
                  <Focusable key={`${e.season}-${e.episode}`} className="hs-shot hs-ep" focusClassName={FOCUSED} noFocusRing onActivate={() => void play(fileOf(e.files), e)}
                    onOKActionDescription={standOfEpisode(e) && !standOfEpisode(e)!.seen ? "Weiterschauen" : "Abspielen"} {...({ "data-episode": i } as any)}>
                    <Art urls={stills(e)} />
                    <span>{standOfEpisode(e)?.seen && "✓  "}{episodeName(e)}</span>
                    <Bar stand={standOfEpisode(e)} />
                  </Focusable>
                ))}
              </Focusable>
            )}
          </Focusable>
        </Focusable>
      </Focusable>
    </div>
  );
}
const backdropOf = (e: Episode) => (e.still ? [e.still.replace(/(image\.tmdb\.org\/t\/p\/)w\d+/, "$1original")] : []);

export function FilmPage() {
  const id = filmPlace.id;
  useEffect(() => void (id === undefined && Navigation.NavigateBack()), []);
  return id === undefined ? null : <FilmDetail key={id} id={id} />;
}
