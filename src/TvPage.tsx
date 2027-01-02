import { Focusable, Navigation } from "@decky/ui";
import { CSSProperties, useEffect, useRef, useState } from "react";

import { Art, Btn, Lines } from "./common";
import { CSS } from "./styles";
import { ChannelDetails, channelDetails, channelOf, hhmm, isChannelRunning, liveNow, liveProgress, loadTv, moveChannelFavorite, playChannel, toggleChannelFavorite, tvPlace, useTv } from "./tv";

const REFRESH_MS = 15000;

function TvDetail({ id }: { id: string }) {
  const [details, setDetails] = useState<ChannelDetails>();
  const [error, setError] = useState<string>();
  const [starting, setStarting] = useState(false);
  const [, tick] = useState(0);
  const { version } = useTv();
  const start = useRef<any>(null);
  const base = channelOf(id);
  const channel = details ?? base;

  useEffect(() => {
    void loadTv(false);
    const timer = window.setInterval(() => tick((n) => n + 1), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [id]);
  // Getrennt vom Laden der Liste: das erhöht `version` und liefe sonst im Kreis.
  useEffect(() => {
    let alive = true;
    channelDetails(id).then(
      (d) => alive && setDetails(d),
      (e) => alive && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => void (alive = false);
  }, [id, version]);

  useEffect(() => {
    const timer = window.setTimeout(() => start.current?.TakeFocus?.(), 40);
    return () => window.clearTimeout(timer);
  }, [!details]);

  if (!channel)
    return (
      <div className="hs-root">
        <style>{CSS}</style>
        <div className="hs-empty">{error ?? ""}</div>
      </div>
    );

  const favorite = base?.favorite ?? details?.favorite ?? false;
  const favOrder = base?.favOrder ?? details?.favOrder ?? null;
  const favTotal = details?.favTotal ?? 0;
  const current = liveNow(details?.now ?? base?.now);
  const pct = liveProgress(current);
  const schedule = details?.schedule ?? [];
  const running = isChannelRunning(channel.id);

  const watch = async () => {
    if (starting) return;
    setStarting(true);
    await playChannel(channel, tvPlace.queue);
    window.setTimeout(() => setStarting(false), 5000);
  };

  const toggleFav = async () => {
    await toggleChannelFavorite(channel.id, !favorite);
    channelDetails(channel.id).then(setDetails, () => {});
  };

  const moveFav = async (delta: number) => {
    await moveChannelFavorite(channel.id, delta);
    channelDetails(channel.id).then(setDetails, () => {});
  };

  const meta = [favOrder ? `Kanal #${favOrder}` : "", channel.group, channel.badge, channel.radio ? "Radio" : "Live-TV"].filter(Boolean).join("  ·  ");

  return (
    <div className="hs-root hs-detail" style={{ "--hs-tile": channel.color } as CSSProperties}>
      <style>{CSS}</style>
      <div className="hs-back">
        <div className="hs-full hs-tvbg" />
        <div className="hs-dshade" />
      </div>
      <Focusable className="hs-scroll" flow-children="column">
        <Focusable className="hs-fold" flow-children="column">
          <div className="hs-dhead">
            <div className="hs-tvhead">
              {channel.logo && (
                <div className="hs-tvlogo">
                  <Art urls={[channel.logo]} fallback={null} />
                </div>
              )}
              <div>
                <div className="hs-title">{channel.name}</div>
                <div className="hs-meta">{meta}</div>
              </div>
            </div>
            {!details && !error && <Lines />}
            {error && <div className="hs-error">{error}</div>}
            {current && (
              <div className="hs-panel hs-tvnow">
                <div className="hs-tvnowhead">
                  <span className="hs-live">● LIVE</span>
                  <b>{current.title}</b>
                  <span>
                    {hhmm(current.start)} – {hhmm(current.stop)}
                  </span>
                </div>
                {pct !== undefined && (
                  <div className="hs-bar">
                    <i style={{ width: `${100 * pct}%` }} />
                  </div>
                )}
                {current.desc && <div className="hs-text">{current.desc}</div>}
              </div>
            )}
          </div>
          <Focusable className="hs-buttons" flow-children="row" {...({ navRef: start } as any)}>
            <Btn main first onActivate={() => void watch()}>
              <span className={starting ? "hs-pulse" : ""}>{starting ? "Startet …" : running ? "Fortsetzen" : "Einschalten"}</span>
            </Btn>
            <Btn onActivate={() => void toggleFav()}>{favorite ? `★  Favorit${favOrder ? ` (#${favOrder})` : ""}` : "☆  Favorit"}</Btn>
            {favorite && favOrder && favOrder > 1 && <Btn onActivate={() => void moveFav(-1)}>{"▲  Vor"}</Btn>}
            {favorite && favOrder && favTotal > favOrder && <Btn onActivate={() => void moveFav(1)}>{"▼  Zurück"}</Btn>}
          </Focusable>
        </Focusable>
        {schedule.length > 0 && (
          <div className="hs-section">
            <div className="hs-label">Danach im Programm</div>
            <div className="hs-tvlist">
              {schedule.map((p) => (
                <div key={`${p.start}-${p.title}`} className="hs-panel hs-tvrow">
                  <span className="hs-tvtime">
                    {hhmm(p.start)} – {hhmm(p.stop)}
                  </span>
                  <div>
                    <b>{p.title}</b>
                    {p.desc && <p>{p.desc}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Focusable>
    </div>
  );
}

export function TvPage() {
  useEffect(() => {
    if (!tvPlace.id) Navigation.NavigateBack();
  }, []);
  return tvPlace.id ? <TvDetail key={tvPlace.id} id={tvPlace.id} /> : null;
}
