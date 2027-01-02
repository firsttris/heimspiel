import { Focusable, GamepadButton, GamepadEvent, Navigation } from "@decky/ui";
import { useEffect, useMemo, useRef, useState } from "react";

import { Art, Btn, FOCUSED, Lines } from "./common";
import { step } from "./Browse";
import { clock, filmPlace, minutes, playName, ratingsOf, seasonName, stills, useNamarrQuelle } from "./filme";
import { useMusic } from "./musik";
import type { Auswahl, Folge, Fortschritt, Quelle } from "./quelle";
import { StremioTitle, stremioPlace, useStremioQuelle } from "./stremio";
import { CSS } from "./styles";

const REFRESH_MS = 1500;

const episodeName = (e: Folge) => `${e.episode}. ${e.title ?? `Folge ${e.episode}`}`;
const shortName = (e: Folge) => (e.season ? `S${e.season} F${e.episode}` : episodeName(e));

/** Die angefangene Folge, nach einer gesehenen die nächste, sonst die erste. */
function nextEpisode<F extends Folge>(all: F[], last: Quelle["last"]): F | undefined {
  const regular = all.filter((e) => e.season > 0);
  const at = last ? all.findIndex((e) => e.season === last.season && e.episode === last.episode) : -1;
  if (at < 0) return regular[0] ?? all[0];
  return last!.watched ? (all[at + 1] ?? all[at]) : all[at];
}

const Bar = ({ stand }: { stand?: Fortschritt }) =>
  stand?.position && stand.duration ? (
    <div className="hs-bar hs-stand">
      <i style={{ width: `${(100 * stand.position) / stand.duration}%` }} />
    </div>
  ) : null;

/** Die Seite eines Films oder einer Serie, gleich woher. */
function Page<F extends Folge>({ q }: { q: Quelle<F> }) {
  const [season, setSeason] = useState(q.season);
  const [picked, setPicked] = useState<number>();
  const [starting, setStarting] = useState(false);
  /** Offene Quellenwahl, für eine Folge oder den Film. */
  const [choosing, setChoosing] = useState<{ folge?: F; list?: Auswahl[]; error?: string }>();
  const [, tick] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const start = useRef<any>(null);
  const first = useRef<any>(null);
  const { head, details, error } = q;

  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  const seasons = useMemo((): { id: number; episodes: F[] }[] => details?.seasons?.map((s) => ({ id: s.season, episodes: s.episodes })) ?? [], [details?.seasons]);
  const all = useMemo(() => seasons.flatMap((s) => s.episodes), [seasons]);
  const next = useMemo(() => {
    const on = nextEpisode(all, q.last);
    // Wer eine Staffel ausgesucht hat, will auch in ihr anfangen.
    const own = q.season === undefined || on?.season === q.season ? undefined : seasons.find((s) => s.id === q.season)?.episodes;
    return own?.find((e) => !q.standOf(e)?.watched) ?? own?.[0] ?? on;
  }, [all, q.version]);
  const shown = seasons.find((s) => s.id === (season ?? next?.season)) ?? seasons[0];
  const episode = picked === undefined ? undefined : shown?.episodes[picked];

  useEffect(() => {
    const timer = window.setTimeout(() => start.current?.TakeFocus?.(), 40);
    return () => window.clearTimeout(timer);
  }, [!details]);
  // Die beste Quelle ist vorgewählt.
  useEffect(() => {
    if (!choosing?.list?.length) return;
    const timer = window.setTimeout(() => first.current?.TakeFocus?.(), 40);
    return () => window.clearTimeout(timer);
  }, [choosing?.list]);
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
  }, [!head]);

  useMusic(q.music, starting);

  if (!head)
    return (
      <div className="hs-root">
        <style>{CSS}</style>
        <div className="hs-empty">{error ?? ""}</div>
      </div>
    );

  const run = async (play: (name: string) => Promise<unknown>, e?: F) => {
    if (starting) return;
    setStarting(true);
    await play(e ? playName(head.title, e) : `${head.title}${head.year ? ` (${head.year})` : ""}`);
    window.setTimeout(() => setStarting(false), 5000);
  };
  const play = (e?: F, again = false, choice?: string) => q.playable(e) && void run((name) => q.play(e, name, again, choice), e);
  const close = () => {
    setChoosing(undefined);
    start.current?.TakeFocus?.();
  };
  const choose = (folge?: F) => {
    if (!q.choices || !q.playable(folge)) return;
    setChoosing({ folge });
    const answer = (found: { list?: Auswahl[]; error?: string }) => setChoosing((now) => (now && now.folge === folge ? { folge, ...found } : now));
    q.choices(folge).then(
      (list) => answer({ list }),
      (e) => answer({ error: e instanceof Error ? e.message : String(e) }),
    );
  };

  const stand = q.standOf(next);
  const resume = q.resume(next);
  const which = next ? shortName(next) : "";
  const label = starting ? "Startet …" : q.running(next) ? "Fortsetzen" : [resume ? "Weiterschauen" : next ? "Abspielen" : "Film abspielen", which].filter(Boolean).join("  ");
  const ratings = ratingsOf(details?.ratings);
  const about = choosing ? undefined : episode;
  const text = about ? about.overview : details?.overview;
  const aboutStand = about && q.standOf(about);
  const meta = about
    ? [
        seasonName(about.season),
        about.airDate && new Date(`${about.airDate}T12:00`).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" }),
        about.runtime && minutes(about.runtime),
        aboutStand?.watched ? "Gesehen" : aboutStand?.position && `bei ${clock(aboutStand.position)}`,
      ]
        .filter(Boolean)
        .join("  ·  ")
    : [q.status, resume && !next ? `bei ${clock(resume)}${stand?.duration ? ` von ${clock(stand.duration)}` : ""}` : stand?.watched && !next ? "Gesehen" : ""].filter(Boolean).join("  ·  ");
  // X: auf einer Folge diese, sonst der Film oder die Folge, die der große Knopf startet.
  const target = about ?? next;
  const targetStand = about ? aboutStand : stand;
  const toggleSeen = () => q.playable(target) && q.markSeen(target, !targetStand?.watched);
  const onButtonDown = (e: GamepadEvent) => {
    const dir = e.detail?.button === GamepadButton.BUMPER_LEFT ? -1 : e.detail?.button === GamepadButton.BUMPER_RIGHT ? 1 : 0;
    if (!dir || seasons.length < 2 || !shown) return;
    setSeason(step(seasons, shown.id, dir));
    setPicked(undefined);
    if (choosing) close();
    else start.current?.TakeFocus?.();
  };
  const facts = q.facts();
  const backdrop = head.poster ? <img className="hs-blur" src={head.poster} /> : null;

  return (
    <div className="hs-root hs-detail" ref={root}>
      <style>{CSS}</style>
      <div className="hs-back">
        <div className="hs-full">
          <Art urls={head.backdrops} fallback={backdrop} />
        </div>
        {about && stills(about).length > 0 && (
          <div className="hs-full" key={about.still}>
            <Art urls={backdropOf(about)} />
          </div>
        )}
        <div className="hs-dshade" />
      </div>
      <Focusable
        className="hs-scroll"
        flow-children="column"
        onButtonDown={onButtonDown}
        onSecondaryButton={toggleSeen}
        onSecondaryActionDescription={targetStand?.watched ? "Nicht gesehen" : "Gesehen"}
        {...(choosing ? { onCancelButton: close } : {})}
      >
        <Focusable className="hs-fold" flow-children="column">
          <div className="hs-dhead">
            <div className="hs-title">{head.title}</div>
            {about && <div className="hs-episode">{episodeName(about)}</div>}
            <div className="hs-meta">{meta}</div>
            {!about && ratings.length > 0 && (
              <div className="hs-critics">
                {ratings.map((r) => (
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
            {!details && !error && <Lines />}
            {error && <div className="hs-error">{error}</div>}
            {text && <div className="hs-text">{text}</div>}
          </div>
          <Focusable className="hs-buttons" flow-children="row" {...({ navRef: start } as any)}>
            <Btn main first onActivate={() => play(next)}>
              <span className={starting ? "hs-pulse" : ""}>{label}</span>
            </Btn>
            {resume > 0 && <Btn onActivate={() => play(next, true)}>Von vorn</Btn>}
            {details?.trailer && <Btn onActivate={() => q.playTrailer(details.trailer!)}>{q.trailerRunning() ? "Trailer fortsetzen" : "Trailer"}</Btn>}
            {q.versions?.(next).map((v) => (
              <Btn key={v.key} onActivate={() => void run(v.play, next)}>
                {v.label}
              </Btn>
            ))}
            {q.choices && <Btn onActivate={() => (choosing ? close() : choose(next))}>Quellen</Btn>}
            {q.star && <Btn onActivate={q.star.toggle}>{q.star.on ? "★  Bibliothek" : "☆  Bibliothek"}</Btn>}
            {q.collection && <Btn onActivate={q.collection}>In deiner Sammlung</Btn>}
          </Focusable>
          {choosing?.folge && (
            <div className="hs-season">
              <b>Quellen</b>
              <span className="hs-hint">{shortName(choosing.folge)}</span>
            </div>
          )}
          {shown && !choosing && (
            <div className="hs-season">
              {seasons.length > 1 && <span className="hs-key">L1</span>}
              <b>{seasonName(shown.id)}</b>
              {seasons.length > 1 && <span className="hs-key">R1</span>}
              <span className="hs-hint">{shown.episodes.length === 1 ? "1 Folge" : `${shown.episodes.length} Folgen`}</span>
            </div>
          )}
          <Focusable className="hs-lower" flow-children="row">
            {choosing && (
              <Focusable className="hs-streams" flow-children="row">
                {!choosing.list && <span className={choosing.error ? "hs-error" : "hs-hint"}>{choosing.error ?? "Quellen werden gesucht …"}</span>}
                {choosing.list?.length === 0 && <span className="hs-hint">Keine direkten Real-Debrid-/HTTP-Quellen gefunden.</span>}
                {choosing.list?.map((s, i) => (
                  <Focusable
                    key={s.id}
                    className="hs-panel hs-stream"
                    focusClassName={FOCUSED}
                    noFocusRing
                    preferredFocus={i === 0}
                    {...((i === 0 ? { navRef: first } : {}) as any)}
                    onActivate={() => play(choosing.folge, false, s.id)}
                    onOKActionDescription="Abspielen"
                  >
                    <b>{s.label}</b>
                    <span>{s.detail}</span>
                    {i === 0 && <span>Beste Wahl</span>}
                  </Focusable>
                ))}
              </Focusable>
            )}
            {!choosing && !shown && facts.length > 0 && (
              <div className="hs-panel hs-tech">
                <dl>
                  {facts.map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
            {!choosing && shown && (
              <Focusable className="hs-shots" flow-children="row" key={shown.id}>
                {shown.episodes.map((e, i) => {
                  const s = q.standOf(e);
                  return (
                    <Focusable
                      key={`${e.season}-${e.episode}`}
                      className="hs-shot hs-ep"
                      focusClassName={FOCUSED}
                      noFocusRing
                      onActivate={() => play(e)}
                      onOKActionDescription={q.resume(e) ? "Weiterschauen" : "Abspielen"}
                      {...(q.choices ? { onOptionsButton: () => choose(e), onOptionsActionDescription: "Quellen" } : {})}
                      {...({ "data-episode": i } as any)}
                    >
                      <Art urls={stills(e)} />
                      <span>
                        {s?.watched && "✓  "}
                        {episodeName(e)}
                      </span>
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
const backdropOf = (e: Folge) => (e.still ? [e.still.replace(/(image\.tmdb\.org\/t\/p\/)w\d+/, "$1original")] : []);

const Namarr = ({ id }: { id: number }) => <Page q={useNamarrQuelle(id)} />;
const Stremio = ({ title }: { title: StremioTitle }) => <Page q={useStremioQuelle(title)} />;

export function FilmPage({ stremio }: { stremio?: boolean }) {
  // Gemerkt beim Öffnen: Ein Sprung in die Sammlung darf diese Seite nicht umwidmen.
  const [at] = useState(() => (stremio ? { title: stremioPlace.title } : { id: filmPlace.id }));
  const missing = at.title === undefined && at.id === undefined;
  useEffect(() => void (missing && Navigation.NavigateBack()), []);
  if (at.title) return <Stremio key={`${at.title.kind}:${at.title.id}`} title={at.title} />;
  return at.id === undefined ? null : <Namarr key={at.id} id={at.id} />;
}
