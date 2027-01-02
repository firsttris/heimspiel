import { Focusable } from "@decky/ui";
import { ReactNode, useEffect, useRef, useState } from "react";

import { Art, FOCUSED, Lines } from "./common";
import { Block, Info, Requirement, Wanted, loadInfo } from "./info";
import { CSS } from "./styles";
import { playTrailer } from "./trailer";

const TRAILER_DELAY_MS = 500;
/** So viel Text steht höchstens in einem anwählbaren Stück der Beschreibung. */
const TEXT_CHARS = 700;

export function TrailerVideo({ url, direct, muted, onFail, onEnd }: { url: string; direct: boolean; muted?: boolean; onFail?: () => void; onEnd?: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const stop = new AbortController();
    const timer = window.setTimeout(() => {
      if (!ref.current) return;
      ref.current.muted = !!muted;
      if (direct) ref.current.src = url;
      (direct ? ref.current.play() : playTrailer(ref.current, url, stop.signal)).catch((e) => stop.signal.aborted || console.error("[heimspiel] Trailer", e));
    }, TRAILER_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      stop.abort();
      ref.current?.pause();
    };
  }, [url]);
  return <video ref={ref} className={`hs-video ${playing ? "hs-playing" : ""}`} onPlaying={() => setPlaying(true)} onError={onFail} onEnded={() => (setPlaying(false), onEnd?.())} />;
}

/** Lädt die Angaben zum Spiel; bis dahin und wenn es keine gibt, bleibt die Seite ohne sie. */
export function useInfo(w: Wanted | undefined): { info?: Info; loading: boolean } {
  const [info, setInfo] = useState<Info>();
  const [loading, setLoading] = useState(!!w);
  const key = w && `${w.steamId}|${w.entry?.key}|${w.name}`;
  useEffect(() => {
    let alive = true;
    setLoading(!!w);
    if (w)
      loadInfo(w)
        .then(
          (x) => alive && setInfo(x),
          (e) => console.error("[heimspiel]", e),
        )
        .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [key]);
  return { info, loading };
}

function split(about: Block[]): Block[][] {
  const parts: Block[][] = [];
  let size = 0;
  for (const b of about) {
    const last = parts[parts.length - 1];
    if (!last || size + b.text.length > TEXT_CHARS || (b.kind === "heading" && last.some((x) => x.kind === "text"))) {
      parts.push([b]);
      size = b.text.length;
    } else {
      last.push(b);
      size += b.text.length;
    }
  }
  return parts;
}

const Panel = ({ className, children }: { className?: string; children: ReactNode }) => (
  <Focusable className={`hs-part ${className ?? ""}`} focusClassName={FOCUSED} noFocusRing onActivate={() => {}} onOKActionDescription={null}>
    {children}
  </Focusable>
);

const Requirements = ({ title, list }: { title: string; list: Requirement[] }) => (
  <Panel>
    <h3>{title}</h3>
    <dl>
      {list.map((r, i) => (
        <div key={i} className={r.name ? "" : "hs-whole"}>
          {r.name && <dt>{r.name}</dt>}
          <dd>{r.value}</dd>
        </div>
      ))}
    </dl>
  </Panel>
);

function More({ info }: { info: Info }) {
  const facts = (
    [
      ["Entwickler", info.developer],
      ["Publisher", info.publisher],
      ["Erschienen", info.release],
      ["Spielbar als", info.features.join(", ")],
      ["Sprachen", info.languages],
      ["Emulator", info.emulator ?? ""],
      ["Hinweise", info.notes.join(" · ")],
    ] as const
  ).filter(([, v]) => v);
  const about = split(info.about);
  return (
    <>
      {facts.length > 0 && (
        <section>
          <h2>Auf einen Blick</h2>
          <Panel>
            <dl>
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </section>
      )}
      {about.length > 0 && (
        <section>
          <h2>Über das Spiel</h2>
          {about.map((part, i) => (
            <Panel key={i}>{part.map((b, j) => (b.kind === "heading" ? <h3 key={j}>{b.text}</h3> : <p key={j}>{b.text}</p>))}</Panel>
          ))}
        </section>
      )}
      {(info.devices.length > 0 || info.minimum.length > 0 || info.recommended.length > 0) && (
        <section>
          <h2>Systemanforderungen</h2>
          {info.devices.length > 0 && (
            <Focusable className="hs-pair" flow-children="row">
              {info.devices.map((d) => (
                <Panel key={d.name} className={`hs-device hs-${d.grade}`}>
                  <h3>{d.name}</h3>
                  <b>{d.verdict}</b>
                  {d.reasons.map((r) => (
                    <p key={r}>{r}</p>
                  ))}
                </Panel>
              ))}
            </Focusable>
          )}
          <Focusable className="hs-pair" flow-children="row">
            {info.minimum.length > 0 && <Requirements title="Mindestens" list={info.minimum} />}
            {info.recommended.length > 0 && <Requirements title="Empfohlen" list={info.recommended} />}
          </Focusable>
        </section>
      )}
    </>
  );
}

export function Ratings({ info }: { info: Info }) {
  const { reviews, metacritic, proton, score, critics } = info;
  if (!reviews && !metacritic && !proton && !score && !critics?.length) return null;
  return (
    <div className="hs-ratings">
      {reviews && (
        <span className={`hs-${reviews.grade}`}>
          <b>{reviews.verdict}</b>
          {reviews.count}
        </span>
      )}
      {metacritic && (
        <span className={metacritic >= 75 ? "hs-positive" : metacritic >= 50 ? "hs-mixed" : "hs-negative"}>
          <b>{metacritic}</b>Metacritic
        </span>
      )}
      {score && (
        <span className={score.percent >= 70 ? "hs-positive" : score.percent >= 45 ? "hs-mixed" : "hs-negative"}>
          <b>{score.value}</b>
          {score.label}
        </span>
      )}
      {critics?.map((c) => (
        <span key={c.source} className={c.percent >= 70 ? "hs-positive" : c.percent >= 50 ? "hs-mixed" : "hs-negative"}>
          <b>
            {c.value}
            {c.of === "%" ? " %" : ""}
          </b>
          {c.source}
        </span>
      ))}
      {proton && (
        <span className={proton === "Läuft nicht" ? "hs-negative" : proton === "Bronze" ? "hs-mixed" : "hs-positive"}>
          <b>{proton}</b>ProtonDB
        </span>
      )}
    </div>
  );
}

interface Props {
  name: string;
  heroes: string[];
  logos: string[];
  meta: string;
  info?: Info;
  /** Angaben, Trailer und Bilder sind noch unterwegs. */
  loading?: boolean;
  /** Unter dem Kopf, etwa ein Ladebalken. */
  status?: ReactNode;
  buttons: ReactNode;
  /** Kacheln vor Trailern und Bildern. */
  panels?: ReactNode;
  /** Kein Trailer, solange das Spiel startet oder läuft. */
  quiet?: boolean;
}

/** Aufbau der Spieleseite, gleich für Spiele aus Steam, aus Laufzeit und noch nicht installierte. */
export interface Media {
  /** `film`: ein Trailer von YouTube. */
  kind: "video" | "trailer" | "shot" | "film";
  url: string;
  thumb: string;
  /** Die echte Rückseite der Verpackung. */
  back?: boolean;
}
/** Erst die Trailer, dann die Bilder. */
export const mediaOf = (info: Info): Media[] => [
  ...info.trailers.map((t): Media => ({ kind: t.direct ? "video" : "trailer", url: t.manifest, thumb: t.thumb })),
  ...info.shots.map((s): Media => ({ kind: "shot", url: s.full, thumb: s.small, back: s.back })),
];

export function GamePage({ name, heroes, logos, meta, info, loading, status, buttons, panels, quiet }: Props) {
  const [picked, setPicked] = useState<{ kind: string; url: string }>();
  const [below, setBelow] = useState(false);
  const [cinema, setCinema] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const start = useRef<any>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => start.current?.TakeFocus?.(), 40);
    const el = root.current;
    const observer = new MutationObserver(() => {
      const f = el?.querySelector<HTMLElement>(`.${FOCUSED}`);
      if (!f) return;
      const media = f.classList.contains("hs-shot") ? f.dataset : undefined;
      setPicked((old) => (old?.url === media?.url ? old : media && { kind: media.kind!, url: media.url! }));
      const deep = !!f.closest("section");
      setBelow(deep);
      if (deep) f.scrollIntoView({ behavior: "smooth", block: "center" });
      else {
        scroller.current?.scrollTo({ top: 0, behavior: "smooth" });
        // Nur waagerecht, sonst wandert die ganze Seite mit.
        const strip = media && f.parentElement;
        if (strip) strip.scrollTo({ left: f.offsetLeft - strip.offsetLeft - (strip.clientWidth - f.clientWidth) / 2, behavior: "smooth" });
      }
      if (!media) setCinema(false);
    });
    if (el) observer.observe(el, { subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  const media = info ? mediaOf(info) : [];
  return (
    <div className={`hs-root hs-detail ${picked ? "hs-looking" : ""} ${below ? "hs-below" : ""} ${cinema && picked ? "hs-cinema" : ""}`} ref={root}>
      <style>{CSS}</style>
      <div className="hs-back">
        <div className="hs-full">
          <Art urls={[...heroes, ...(info?.hero ? [info.hero] : [])]} />
        </div>
        {picked?.kind === "shot" && (
          <div className="hs-full" key={picked.url}>
            <Art urls={[picked.url]} />
          </div>
        )}
        {picked && picked.kind !== "shot" && !quiet && (
          <div className="hs-full" key={picked.url}>
            <TrailerVideo url={picked.url} direct={picked.kind === "video"} />
          </div>
        )}
        <div className="hs-dshade" />
      </div>
      <Focusable className="hs-scroll" ref={scroller} flow-children="column" {...(cinema ? { onCancelButton: () => setCinema(false), onCancelActionDescription: "Vollbild beenden" } : {})}>
        <Focusable className="hs-fold" flow-children="column">
          <div className="hs-dhead">
            <Art className="hs-logo" urls={logos} fallback={<div className="hs-title">{name}</div>} />
            <div className="hs-meta">{meta}</div>
            {info && <Ratings info={info} />}
            {loading && <Lines />}
            {info?.text && <div className="hs-text">{info.text}</div>}
            {!!info?.tags.length && (
              <div className="hs-chips">
                {info.tags.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
            )}
            {status}
          </div>
          <Focusable className="hs-buttons" flow-children="row" {...({ navRef: start } as any)}>
            {buttons}
          </Focusable>
          <Focusable className="hs-lower" flow-children="row">
            {panels}
            {loading && (
              <div className="hs-shots">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="hs-shot hs-load" />
                ))}
              </div>
            )}
            {media.length > 0 && (
              <Focusable className="hs-shots" flow-children="row">
                {media.map((m) => (
                  <Focusable
                    key={m.url}
                    className="hs-shot"
                    focusClassName={FOCUSED}
                    noFocusRing
                    onActivate={() => setCinema((c) => !c)}
                    onOKActionDescription={cinema ? "Verkleinern" : "Vollbild"}
                    {...({ "data-kind": m.kind, "data-url": m.url } as any)}
                  >
                    <img src={m.thumb} draggable={false} />
                    {m.kind !== "shot" && <i className="hs-play" />}
                  </Focusable>
                ))}
              </Focusable>
            )}
          </Focusable>
        </Focusable>
        {info && <More info={info} />}
      </Focusable>
    </div>
  );
}
