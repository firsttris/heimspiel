import { Focusable, GamepadButton, GamepadEvent, Navigation } from "@decky/ui";
import { useEffect, useMemo, useRef, useState } from "react";

import { Art, Btn, FOCUSED, Lines } from "./common";
import { step } from "./Browse";
import { Details, Episode, File, Stand, backdrops, clock, fileFacts, fileLabel, filmDetails, filmPlace, filmStatus, isFilmRunning, isTrailerRunning, loadFilms, markSeen, minutes, playFilm, playTrailer, ratingsOf, standsOf, stills, themeOf, titleOf, useFilme } from "./filme";
import { useMusic } from "./musik";
import { CSS } from "./styles";

const REFRESH_MS = 1500;

const seasonName = (n: number) => (n === 0 ? "Extras" : `Staffel ${n}`);
const episodeName = (e: Episode) => `${e.episode}. ${e.title ?? `Folge ${e.episode}`}`;
const standOfEpisode = (title: number, e: Episode): Stand | undefined => standsOf(title).find((s) => s.season === e.season && s.episode === e.episode);

/** Die angefangene Folge, nach einer gesehenen die nächste, sonst die erste. */
function nextEpisode(all: Episode[], title: number): Episode | undefined {
  const regular = all.filter((e) => e.season > 0);
  const last = standsOf(title).find((s) => s.watched || s.position !== null);
  const is = (e: Episode) => e.season === last?.season && e.episode === last?.episode;
  const at = last ? all.findIndex(is) : -1;
  if (at < 0) return regular[0] ?? all[0];
  return last!.watched ? (all[at + 1] ?? all[at]) : all[at];
}
/** Bei mehreren Dateien die angefangene, nach einem zu Ende gesehenen Teil der nächste, sonst die erste. */
function fileOf(files: File[], stand?: Stand): File | undefined {
  const last = files.find((f) => f.id === stand?.fileId);
  if (!last || stand!.watched) return files[0];
  return stand!.position === null && last.part ? (files.find((f) => f.part === last.part! + 1) ?? files[0]) : last;
}
/** Ab wo es weitergeht; eine inzwischen kürzere Datei beginnt lieber von vorn. */
const resumeAt = (file?: File, stand?: Stand) => (file && stand?.position && (!file.duration || stand.position < file.duration) ? stand.position : 0);

const Bar = ({ stand }: { stand?: Stand }) => (stand?.position && stand.duration ? <div className="hs-bar hs-stand"><i style={{ width: `${(100 * stand.position) / stand.duration}%` }} /></div> : null);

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

  useMusic(details?.theme ? () => themeOf(id) : undefined, starting);

  if (!title) return <div className="hs-root"><style>{CSS}</style><div className="hs-empty">{error ?? ""}</div></div>;

  const play = async (file: File | undefined, e?: Episode, at = 0) => {
    if (!file || starting) return;
    setStarting(true);
    const name = e ? `${title.title}  ·  ${e.season ? `S${e.season} F${e.episode}` : "Extra"}${e.title ? `  ${e.title}` : ""}` : `${title.title}${title.year ? ` (${title.year})` : ""}`;
    await playFilm(title, file, name, at);
    window.setTimeout(() => setStarting(false), 5000);
  };
  const files = next?.files ?? details?.files ?? [];
  const stand = next ? standOfEpisode(id, next) : standsOf(id)[0];
  const file = fileOf(files, stand);
  const resume = resumeAt(file, stand);
  const which = next ? (next.season ? `S${next.season} F${next.episode}` : episodeName(next)) : "";
  const label = starting ? "Startet …" : file && isFilmRunning(file.id) ? "Fortsetzen" : [resume ? "Weiterschauen" : next ? "Abspielen" : "Film abspielen", which].filter(Boolean).join("  ");
  const ratings = ratingsOf(details?.ratings);
  const about = episode ?? undefined;
  const text = about ? about.overview : details?.overview;
  const aboutStand = about && standOfEpisode(id, about);
  const meta = about
    ? [seasonName(about.season), about.airDate && new Date(`${about.airDate}T12:00`).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" }), about.runtime && minutes(about.runtime), aboutStand?.watched ? "Gesehen" : aboutStand?.position && `bei ${clock(aboutStand.position)}`].filter(Boolean).join("  ·  ")
    : [filmStatus(title), resume && !next ? `bei ${clock(resume)}${stand?.duration ? ` von ${clock(stand.duration)}` : ""}` : stand?.watched && !next ? "Gesehen" : ""].filter(Boolean).join("  ·  ");
  // X: auf einer Folge diese, sonst der Film oder die Folge, die der große Knopf startet.
  const target = about ?? next;
  const targetStand = about ? aboutStand : stand;
  const targetFile = target ? target.files[0] : file;
  const toggleSeen = () => targetFile && void markSeen(targetFile.id, !targetStand?.watched);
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
      <Focusable className="hs-scroll" flow-children="column" onButtonDown={onButtonDown}
        onSecondaryButton={toggleSeen} onSecondaryActionDescription={targetStand?.watched ? "Nicht gesehen" : "Gesehen"}>
        <Focusable className="hs-fold" flow-children="column">
          <div className="hs-dhead">
            <div className="hs-title">{title.title}</div>
            {about && <div className="hs-episode">{episodeName(about)}</div>}
            <div className="hs-meta">{meta}</div>
            {!about && ratings.length > 0 && (
              <div className="hs-critics">
                {ratings.map((r) => <div key={r.source}><b>{r.value} <small>{r.of}</small></b><span><i style={{ background: r.color }} />{r.source}</span><em>{r.by}</em></div>)}
              </div>
            )}
            {!details && !error && <Lines />}
            {error && <div className="hs-error">{error}</div>}
            {text && <div className="hs-text">{text}</div>}
          </div>
          <Focusable className="hs-buttons" flow-children="row" {...({ navRef: start } as any)}>
            <Btn main first onActivate={() => void play(file, next, resume)}><span className={starting ? "hs-pulse" : ""}>{label}</span></Btn>
            {resume > 0 && <Btn onActivate={() => void play(file, next)}>Von vorn</Btn>}
            {details?.trailer && <Btn onActivate={() => void playTrailer(title, details.trailer!)}>{isTrailerRunning(title) ? "Trailer fortsetzen" : "Trailer"}</Btn>}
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
                {shown.episodes.map((e, i) => {
                  const s = standOfEpisode(id, e);
                  const f = fileOf(e.files, s);
                  return (
                  <Focusable key={`${e.season}-${e.episode}`} className="hs-shot hs-ep" focusClassName={FOCUSED} noFocusRing onActivate={() => void play(f, e, resumeAt(f, s))}
                    onOKActionDescription={resumeAt(f, s) ? "Weiterschauen" : "Abspielen"} {...({ "data-episode": i } as any)}>
                    <Art urls={stills(e)} />
                    <span>{s?.watched && "✓  "}{episodeName(e)}</span>
                    <Bar stand={s} />
                  </Focusable>
                  );
                })}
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
