import { Router } from "@decky/ui";
import { useEffect, useState } from "react";

import { Art, Lines } from "./common";
import { Ratings, TrailerVideo } from "./GamePage";
import { Info, loadInfo } from "./info";
import { entryOf } from "./laufzeit";
import { App, coverUrls, isLauncher, isShortcut, logoUrls, statusText } from "./steam";

/** Erst nachsehen, wenn man kurz auf einem Spiel bleibt. */
const SETTLE_MS = 250;
const NEXT_SHOT_MS = 4000;

export function infoFor(app: App): Promise<Info | undefined> {
  if (app.own) return app.own.info?.() ?? Promise.resolve(undefined);
  if (isLauncher(app)) return Promise.resolve(undefined);
  if (app.store) return loadInfo({ name: app.display_name, entry: app.store });
  return loadInfo(isShortcut(app) ? { name: app.display_name, entry: entryOf(app.appid) } : { steamId: app.appid, name: app.display_name });
}

/** Trailer ohne Ton, oder die Bilder nacheinander, wenn es keinen gibt. */
export function Screen({ info }: { info: Info }) {
  const [i, setI] = useState(0);
  const trailer = Router.MainRunningApp ? undefined : info.trailers[0];
  const { shots } = info;
  useEffect(() => {
    if (trailer || shots.length < 2) return;
    const timer = window.setInterval(() => setI((n) => (n + 1) % shots.length), NEXT_SHOT_MS);
    return () => window.clearInterval(timer);
  }, [info]);
  const still = trailer?.thumb ?? shots[i]?.small;
  if (!still) return null;
  return (
    <div className="hs-screen">
      <Art key={still} urls={[still]} wait={i === 0 && <div className="hs-load" />} />
      {trailer && <TrailerVideo url={trailer.manifest} direct={!!trailer.direct} muted />}
    </div>
  );
}

/** Rechts neben der Liste: das gewählte Spiel auf einen Blick. */
export function Side({ app }: { app: App }) {
  const [info, setInfo] = useState<Info>();
  const [loading, setLoading] = useState(!isLauncher(app));
  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(
      () =>
        infoFor(app)
          .then(
            (x) => alive && setInfo(x),
            (e) => console.error("[heimspiel]", e),
          )
          .finally(() => alive && setLoading(false)),
      SETTLE_MS,
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [app.appid]);
  const facts = info ? [info.developer || info.publisher, info.release, info.features.slice(0, 3).join(", ")].filter(Boolean).join("  ·  ") : "";
  const about = info?.about.filter((b) => b.kind === "text").map((b) => b.text) ?? [];
  const text = about.length ? about : [info?.text ?? app.own?.text ?? ""];
  return (
    <div className="hs-side">
      <div className="hs-media">
        <Art className="hs-cover" urls={coverUrls(app)} />
        {info && <Screen info={info} />}
        {loading && <div className="hs-screen hs-load" />}
      </div>
      <Art className="hs-logo" urls={logoUrls(app)} fallback={<div className="hs-title">{app.display_name}</div>} />
      <div className="hs-meta">{statusText(app)}</div>
      {info && <Ratings info={info} />}
      {facts && <div className="hs-meta">{facts}</div>}
      {!!info?.tags.length && (
        <div className="hs-chips">
          {info.tags.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      )}
      {loading && !app.own?.text ? (
        <Lines />
      ) : (
        <div className="hs-about">
          {text.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </div>
      )}
    </div>
  );
}
