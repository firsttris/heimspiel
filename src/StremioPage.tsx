import { Focusable, GamepadButton, GamepadEvent, Navigation } from "@decky/ui";
import { useEffect, useMemo, useRef, useState } from "react";

import { step } from "./Browse";
import { Art, Btn, FOCUSED, Lines } from "./common";
import { clock } from "./filme";
import {
  StremioDetails,
  StremioEpisode,
  StremioKind,
  StremioStand,
  StremioStream,
  isStremioRunning,
  loadStremio,
  playStremio,
  stremioDetails,
  stremioPlace,
  stremioStandOf,
  stremioStandsOf,
  stremioStatus,
  stremioStreams,
  stremioTitleOf,
  toggleStremioLibrary,
  useStremio,
} from "./stremio";
import { CSS } from "./styles";

const REFRESH_MS = 1500;
const seasonName = (n: number) => (n === 0 ? "Extras" : `Staffel ${n}`);
const episodeName = (e: StremioEpisode) => `${e.episode}. ${e.title ?? `Folge ${e.episode}`}`;

function nextEpisode(all: StremioEpisode[], id: string): StremioEpisode | undefined {
  const regular = all.filter((e) => e.season > 0);
  const last = stremioStandsOf(id)[0];
  const at = last ? all.findIndex((e) => e.videoId === last.videoId) : -1;
  if (at < 0) return regular[0] ?? all[0];
  return last.seen ? (all[at + 1] ?? all[at]) : all[at];
}

const Bar = ({ stand }: { stand?: StremioStand }) => (stand && !stand.seen ? <div className="hs-bar hs-stand"><i style={{ width: `${(100 * stand.position) / stand.duration}%` }} /></div> : null);

function StremioDetail({ kind, id }: { kind: StremioKind; id: string }) {
  const [details, setDetails] = useState<StremioDetails>();
  const [error, setError] = useState<string>();
  const [season, setSeason] = useState<number>();
  const [picked, setPicked] = useState<number>();
  const [streams, setStreams] = useState<StremioStream[]>();
  const [streamsFor, setStreamsFor] = useState<string>();
  const [streamError, setStreamError] = useState<string>();
  const [showStreams, setShowStreams] = useState(false);
  const [inLibrary, setInLibrary] = useState<boolean>();
  const [starting, setStarting] = useState(false);
  const [, tick] = useState(0);
  const { version } = useStremio();
  const root = useRef<HTMLDivElement>(null);
  const start = useRef<any>(null);
  const title = details ?? stremioTitleOf(id);

  useEffect(() => {
    let alive = true;
    stremioDetails(kind, id).then(
      (d) => {
        if (!alive) return;
        setDetails(d);
        setInLibrary(d.inLibrary);
      },
      (e) => alive && setError(e instanceof Error ? e.message : String(e)),
    );
    void loadStremio(false);
    const timer = window.setInterval(() => tick((n) => n + 1), REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [kind, id]);

  const seasons = useMemo(() => details?.seasons?.map((s) => ({ id: s.season, episodes: s.episodes })) ?? [], [details]);
  const all = useMemo(() => seasons.flatMap((s) => s.episodes), [seasons]);
  const next = useMemo(() => nextEpisode(all, id), [all, version]);
  const shown = seasons.find((s) => s.id === (season ?? next?.season)) ?? seasons[0];
  const episode = picked === undefined ? undefined : shown?.episodes[picked];
  const activeVideoId = kind === "movie" ? id : (episode?.videoId ?? next?.videoId);

  useEffect(() => {
    if (!activeVideoId) return;
    let alive = true;
    setStreams(undefined);
    setStreamError(undefined);
    setStreamsFor(activeVideoId);
    stremioStreams(kind, activeVideoId).then(
      (found) => alive && setStreams(found),
      (e) => alive && setStreamError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      alive = false;
    };
  }, [kind, activeVideoId]);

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

  const playStream = async (videoId: string, chosen?: StremioStream, e?: StremioEpisode, again = false) => {
    if (starting) return;
    setStarting(true);
    try {
      let target = chosen;
      if (!target) {
        const list = streamsFor === videoId && streams ? streams : await stremioStreams(kind, videoId);
        if (streamsFor === videoId) setStreams(list);
        target = list[0];
      }
      if (!target) {
        setStreamError("Keine Real-Debrid-/HTTP-Quelle gefunden.");
        setStarting(false);
        return;
      }
      const name = e
        ? `${title.title}  ·  ${e.season ? `S${e.season} F${e.episode}` : "Extra"}${e.title ? `  ${e.title}` : ""}`
        : `${title.title}${title.year ? ` (${title.year})` : ""}`;
      await playStremio(title, videoId, target, name, again);
    } catch (err) {
      setStreamError(err instanceof Error ? err.message : String(err));
    }
    window.setTimeout(() => setStarting(false), 5000);
  };

  const toggleLib = async () => {
    const nextLib = !(inLibrary ?? title.inLibrary);
    setInLibrary(nextLib);
    try {
      await toggleStremioLibrary(title, nextLib);
    } catch (err) {
      setInLibrary(!nextLib);
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const mainVideoId = kind === "movie" ? id : next?.videoId;
  const stand = mainVideoId ? stremioStandOf(mainVideoId) : undefined;
  const resume = stand && !stand.seen;
  const which = next ? (next.season ? `S${next.season} F${next.episode}` : episodeName(next)) : "";
  const best = streamsFor === mainVideoId ? streams?.[0] : undefined;
  const label = starting
    ? "Startet …"
    : mainVideoId && isStremioRunning(mainVideoId)
      ? "Fortsetzen"
      : [resume ? "Weiterschauen" : next ? "Abspielen" : "Film abspielen", which].filter(Boolean).join("  ");
  const about = episode ?? undefined;
  const text = about ? about.overview : details?.overview ?? title.overview;
  const aboutStand = about ? stremioStandOf(about.videoId) : undefined;
  const meta = about
    ? [seasonName(about.season), about.airDate && new Date(`${about.airDate}T12:00`).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" }), aboutStand?.seen ? "Gesehen" : aboutStand && `bei ${clock(aboutStand.position)}`].filter(Boolean).join("  ·  ")
    : [stremioStatus(title), best ? [best.resolution, best.hdr, best.german ? "DE" : "", best.size].filter(Boolean).join(" · ") : "", resume && !next ? `bei ${clock(stand.position)} von ${clock(stand.duration)}` : stand?.seen && !next ? "Gesehen" : ""].filter(Boolean).join("  ·  ");

  const onButtonDown = (e: GamepadEvent) => {
    const dir = e.detail?.button === GamepadButton.BUMPER_LEFT ? -1 : e.detail?.button === GamepadButton.BUMPER_RIGHT ? 1 : 0;
    if (!dir || seasons.length < 2 || !shown) return;
    setSeason(step(seasons, shown.id, dir));
    setPicked(undefined);
    start.current?.TakeFocus?.();
  };

  const libOn = inLibrary ?? title.inLibrary;
  const listStreams = showStreams || (kind === "movie" && (streams?.length ?? 0) > 0);
  const streamTargetEpisode = about ?? next;

  return (
    <div className="hs-root hs-detail" ref={root}>
      <style>{CSS}</style>
      <div className="hs-back">
        <div className="hs-full"><Art urls={title.backdrop ? [title.backdrop] : []} fallback={title.poster ? <img className="hs-blur" src={title.poster} /> : null} /></div>
        {about?.still && <div className="hs-full" key={about.still}><Art urls={[about.still]} /></div>}
        <div className="hs-dshade" />
      </div>
      <Focusable className="hs-scroll" flow-children="column" onButtonDown={onButtonDown}>
        <Focusable className="hs-fold" flow-children="column">
          <div className="hs-dhead">
            <div className="hs-title">{title.title}</div>
            {about && <div className="hs-episode">{episodeName(about)}</div>}
            <div className="hs-meta">{meta}</div>
            {!details && !error && <Lines />}
            {(error || streamError) && <div className="hs-error">{error ?? streamError}</div>}
            {text && <div className="hs-text">{text}</div>}
          </div>
          <Focusable className="hs-buttons" flow-children="row" {...({ navRef: start } as any)}>
            <Btn main first onActivate={() => mainVideoId && void playStream(mainVideoId, best, next)}>
              <span className={starting ? "hs-pulse" : ""}>{label}</span>
            </Btn>
            {resume && mainVideoId && <Btn onActivate={() => void playStream(mainVideoId, best, next, true)}>Von vorn</Btn>}
            {kind === "series" && (
              <Btn onActivate={() => setShowStreams((v) => !v)}>
                {showStreams ? "Folgen" : `Quellen${streams ? ` (${streams.length})` : " …"}`}
              </Btn>
            )}
            <Btn onActivate={() => void toggleLib()}>{libOn ? "★  Bibliothek" : "☆  Bibliothek"}</Btn>
          </Focusable>
          {shown && !showStreams && (
            <div className="hs-season">
              {seasons.length > 1 && <span className="hs-key">L1</span>}
              <b>{seasonName(shown.id)}</b>
              {seasons.length > 1 && <span className="hs-key">R1</span>}
              <span className="hs-hint">{shown.episodes.length === 1 ? "1 Folge" : `${shown.episodes.length} Folgen`}</span>
            </div>
          )}
          <Focusable className="hs-lower" flow-children="row">
            {listStreams && (
              <Focusable className="hs-streams" flow-children="row">
                {streams === undefined && !streamError && <span className="hs-hint">Quellen werden geladen …</span>}
                {streams && streams.length === 0 && !streamError && <span className="hs-hint">Keine direkten Real-Debrid-/HTTP-Quellen gefunden.</span>}
                {streams?.slice(0, 12).map((s, i) => (
                  <Focusable
                    key={`${s.url}-${i}`}
                    className="hs-panel hs-stream"
                    focusClassName={FOCUSED}
                    noFocusRing
                    onActivate={() => activeVideoId && void playStream(activeVideoId, s, streamTargetEpisode)}
                    onOKActionDescription="Quelle abspielen"
                  >
                    <b>{s.label}</b>
                    <span>{s.description.split("\n")[0] || s.name}</span>
                  </Focusable>
                ))}
              </Focusable>
            )}
            {shown && !showStreams && (
              <Focusable className="hs-shots" flow-children="row" key={shown.id}>
                {shown.episodes.map((e, i) => (
                  <Focusable
                    key={`${e.season}-${e.episode}`}
                    className="hs-shot hs-ep"
                    focusClassName={FOCUSED}
                    noFocusRing
                    onActivate={() => void playStream(e.videoId, undefined, e)}
                    onOKActionDescription={stremioStandOf(e.videoId) && !stremioStandOf(e.videoId)!.seen ? "Weiterschauen" : "Abspielen"}
                    {...({ "data-episode": i } as any)}
                  >
                    <Art urls={e.still ? [e.still] : []} />
                    <span>{stremioStandOf(e.videoId)?.seen && "✓  "}{episodeName(e)}</span>
                    <Bar stand={stremioStandOf(e.videoId)} />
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

export function StremioPage() {
  const { kind, id } = stremioPlace;
  useEffect(() => void ((!kind || !id) && Navigation.NavigateBack()), []);
  return !kind || !id ? null : <StremioDetail key={`${kind}:${id}`} kind={kind} id={id} />;
}
