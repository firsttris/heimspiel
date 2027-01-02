import { Focusable, Navigation } from "@decky/ui";
import { CSSProperties, useEffect, useRef, useState } from "react";

import { Art, Btn, FOCUSED, Lines } from "./common";
import { clock, minutes } from "./filme";
import { MediathekDetails, dateText, isMediathekRunning, loadMediathek, markMediathek, mediathekDetails, mediathekItemOf, mediathekMeta, mediathekPlace, mediathekStandOf, pictureOf, playMediathek, useMediathek } from "./mediathek";
import { CSS } from "./styles";

function MediathekDetail({ id, onPick }: { id: string; onPick: (next: string) => void }) {
  const [details, setDetails] = useState<MediathekDetails>();
  const [error, setError] = useState<string>();
  const [starting, setStarting] = useState(false);
  useMediathek();
  const start = useRef<any>(null);
  const item = details?.item ?? mediathekItemOf(id);

  useEffect(() => {
    let alive = true;
    setDetails(undefined);
    setError(undefined);
    mediathekDetails(id).then(
      (d) => alive && setDetails(d),
      (e) => alive && setError(e instanceof Error ? e.message : String(e)),
    );
    void loadMediathek(false);
    return () => {
      alive = false;
    };
  }, [id]);

  useEffect(() => {
    const timer = window.setTimeout(() => start.current?.TakeFocus?.(), 40);
    return () => window.clearTimeout(timer);
  }, [!details, id]);

  if (!item)
    return (
      <div className="hs-root">
        <style>{CSS}</style>
        <div className="hs-empty">{error ?? ""}</div>
      </div>
    );

  const stand = mediathekStandOf(item.id);
  const resume = stand && !stand.seen;
  const running = isMediathekRunning(item.id);
  const related = details?.related ?? [];

  const play = async (target = item, again = false) => {
    if (starting) return;
    setStarting(true);
    await playMediathek(target, again);
    window.setTimeout(() => setStarting(false), 5000);
  };

  const label = starting ? "Startet …" : running ? "Fortsetzen" : resume ? "Weiterschauen" : "Abspielen";

  return (
    <div className="hs-root hs-detail" style={{ "--hs-tile": item.color } as CSSProperties}>
      <style>{CSS}</style>
      <div className="hs-back">
        <div className="hs-full hs-tvbg" />
        <div className="hs-full">
          <Art urls={pictureOf(item)} />
        </div>
        <div className="hs-dshade" />
      </div>
      <Focusable className="hs-scroll" flow-children="column" onSecondaryButton={() => void markMediathek(item.id, !stand?.seen)} onSecondaryActionDescription={stand?.seen ? "Nicht gesehen" : "Gesehen"}>
        <Focusable className="hs-fold" flow-children="column">
          <div className="hs-dhead">
            {item.topic && <div className="hs-episode">{item.topic}</div>}
            <div className="hs-title">{item.title}</div>
            <div className="hs-meta">{mediathekMeta(item, stand)}</div>
            {resume && (
              <div className="hs-bar hs-mbar">
                <i style={{ width: `${(100 * stand.position) / stand.duration}%` }} />
              </div>
            )}
            {!details && !error && <Lines />}
            {error && <div className="hs-error">{error}</div>}
            {item.description && <div className="hs-text">{item.description}</div>}
          </div>
          <Focusable className="hs-buttons" flow-children="row" {...({ navRef: start } as any)}>
            <Btn main first onActivate={() => void play(item, false)}>
              <span className={starting ? "hs-pulse" : ""}>{label}</span>
            </Btn>
            {resume && <Btn onActivate={() => void play(item, true)}>Von vorn</Btn>}
          </Focusable>
        </Focusable>
        {related.length > 0 && (
          <div className="hs-section">
            <div className="hs-label">Mehr aus dieser Reihe</div>
            <div className="hs-tvlist">
              {related.map((r) => {
                const rs = mediathekStandOf(r.id);
                return (
                  <Focusable
                    key={r.id}
                    className="hs-panel hs-tvrow hs-mrow"
                    focusClassName={FOCUSED}
                    noFocusRing
                    onActivate={() => onPick(r.id)}
                    onOKActionDescription="Ansehen"
                    onSecondaryButton={() => void markMediathek(r.id, !rs?.seen)}
                    onSecondaryActionDescription={rs?.seen ? "Nicht gesehen" : "Gesehen"}
                  >
                    <span className="hs-tvtime">
                      {r.duration ? minutes(Math.max(1, Math.round(r.duration / 60))) : ""}
                      {r.timestamp ? <small>{dateText(r.timestamp)}</small> : null}
                    </span>
                    <div>
                      <b>
                        {rs?.seen ? "✓  " : ""}
                        {r.title}
                      </b>
                      {rs && !rs.seen && <small className="hs-mstand">bei {clock(rs.position)}</small>}
                      {r.description && <p>{r.description}</p>}
                    </div>
                  </Focusable>
                );
              })}
            </div>
          </div>
        )}
      </Focusable>
    </div>
  );
}

export function MediathekPage() {
  const [id, setId] = useState(mediathekPlace.id);
  useEffect(() => {
    if (!id) Navigation.NavigateBack();
  }, [id]);
  const pick = (next: string) => {
    mediathekPlace.id = next;
    setId(next);
  };
  return id ? <MediathekDetail key={id} id={id} onPick={pick} /> : null;
}
