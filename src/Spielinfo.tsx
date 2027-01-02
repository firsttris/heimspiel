// Trailer, Bilder, Beschreibung und Bewertungen auf Steams Spielseite im Desktop-Fenster. Spiele, die nicht von Steam
// sind, hätten dort sonst fast nichts.
import { findAllModules } from "@decky/ui";
import { useState } from "react";

import { NAMEN } from "./anstrich-namen";
import { HOST } from "./anstrich-stil";
import { Ratings, TrailerVideo, mediaOf, useInfo } from "./GamePage";
import { entryOf } from "./laufzeit";
import { type App, getApp, isLauncher, isShortcut } from "./steam";

declare const MainWindowBrowserManager: any;

const LOOK_MS = 400;

function Media({ media }: { media: ReturnType<typeof mediaOf> }) {
  const [at, setAt] = useState(0);
  const [plays, setPlays] = useState(false);
  const now = media[at];
  const pick = (i: number) => (setAt(i), setPlays(media[i].kind !== "shot"));
  return (
    <div className="hs-i-media">
      <div className="hs-i-big">
        <img src={now.kind === "shot" ? now.url : now.thumb} />
        {plays && <TrailerVideo key={now.url} url={now.url} direct={now.kind === "video"} onFail={() => setPlays(false)} onEnd={() => setPlays(false)} />}
        {now.kind !== "shot" && !plays && (
          <button type="button" className="hs-i-play" onClick={() => setPlays(true)}>
            ▶ Trailer
          </button>
        )}
        {plays && (
          <button type="button" className="hs-i-stop" onClick={() => setPlays(false)}>
            ✕
          </button>
        )}
      </div>
      {media.length > 1 && (
        <div className="hs-i-strip">
          {media.map((m, i) => (
            <button type="button" key={m.url} className={i === at ? "hs-i-at" : ""} onClick={() => pick(i)}>
              <img src={m.thumb} loading="lazy" />
              {m.kind !== "shot" && <i>▶</i>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Spielinfo({ app }: { app: App }) {
  const { info } = useInfo(isShortcut(app) ? { name: app.display_name, entry: entryOf(app.appid) } : { steamId: app.appid, name: app.display_name });
  if (!info) return null;
  const media = mediaOf(info);
  const facts: [string, string][] = [["Entwickler", info.developer], ["Erschienen", info.release], ["Spielbar", info.features.join(", ")], ...info.devices.map((d): [string, string] => [d.name, d.verdict])];
  return (
    <div className={`hs-i ${media.length ? "" : "hs-i-only"}`}>
      {media.length > 0 && <Media media={media} />}
      <div className="hs-i-side">
        <Ratings info={info} />
        {info.text && <p>{info.text}</p>}
        {info.tags.length > 0 && (
          <div className="hs-i-tags">
            {info.tags.map((t) => (
              <span key={t}>{t}</span>
            ))}
          </div>
        )}
        <dl>
          {facts
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
        </dl>
      </div>
    </div>
  );
}

type Root = { render(node: unknown): void; unmount(): void };
const createRoot = (host: Element): Root | undefined => findAllModules((m: any) => m?.createRoot)[0]?.createRoot(host);

/** Setzt den Zusatz auf jede Spielseite dieses Fensters; zurück kommt, was ihn wieder entfernt. */
export function addGameInfo(doc: Document): () => void {
  const shown: { root?: Root; host?: Element; appid?: number } = {};
  const clear = () => {
    shown.root?.unmount();
    shown.host?.remove();
    shown.root = shown.host = shown.appid = undefined;
  };
  const look = () => {
    const appid = Number(/^\/library\/app\/(\d+)$/.exec(MainWindowBrowserManager?.m_lastLocation?.pathname ?? "")?.[1]);
    const place = appid ? doc.querySelector(`.${NAMEN.SpielInhalt}`) : null;
    if (shown.appid === appid && shown.host?.parentElement === place && place) return;
    clear();
    const app = getApp(appid);
    if (!place || !app || isLauncher(app)) return;
    const host = doc.createElement("div");
    host.className = HOST;
    const root = createRoot(host);
    if (!root) return;
    place.append(host);
    Object.assign(shown, { root, host, appid });
    root.render(<Spielinfo key={appid} app={app} />);
  };
  const timer = window.setInterval(look, LOOK_MS);
  return () => {
    window.clearInterval(timer);
    clear();
  };
}
