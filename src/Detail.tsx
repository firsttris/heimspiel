import { Focusable, Navigation, useParams } from "@decky/ui";
import { ReactNode, useEffect, useState } from "react";

import { Btn, FOCUSED } from "./common";
import { Local, loadLocal, sizeText } from "./details";
import { RomPage } from "./ConsolePage";
import { FilmPage } from "./FilmPage";
import { GamePage, useInfo } from "./GamePage";
import { Home } from "./Home";
import { MediathekPage } from "./MediathekPage";
import { mediathekPlace } from "./mediathek";
import { rubrikPlace } from "./rubriken";
import { SearchPage } from "./SearchPage";
import { SendungPage } from "./SendungPage";
import { TvPage } from "./TvPage";
import { place } from "./konsolen";
import { entryOf } from "./laufzeit";
import { started } from "./start";
import { tvPlace } from "./tv";
import { App, ROM_LAUNCHER, actionLabel, asking, getApp, heroUrls, isFavorite, isLauncher, isRunning, isShortcut, logoUrls, onLaunch, play, playtime, progress, statusText, toggleFavorite } from "./steam";

const REFRESH_MS = 1000;
const LAUNCH_MAX_MS = 60000;

function Detail({ app, onSteamPage }: { app: App; onSteamPage: () => void }) {
  const [local, setLocal] = useState<Local>();
  const [starting, setStarting] = useState(false);
  const [favorite, setFavorite] = useState(() => isFavorite(app));
  const [, tick] = useState(0);
  const shortcut = isShortcut(app);
  const { info, loading } = useInfo(isLauncher(app) ? undefined : shortcut ? { name: app.display_name, entry: entryOf(app.appid) } : { steamId: app.appid, name: app.display_name });

  useEffect(() => {
    let alive = true;
    loadLocal(app).then(
      (x) => alive && setLocal(x),
      (e) => console.error("[heimspiel]", e),
    );
    const timer = window.setInterval(() => tick((n) => n + 1), REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [app.appid]);

  // Startanzeige; hat Steam eine Rückfrage oder einen Fehler, übernimmt Steams eigene Seite.
  useEffect(() => onLaunch(app, { start: () => setStarting(true), end: () => setStarting(false), ask: onSteamPage }), [app.appid]);
  useEffect(() => {
    if (!starting) return;
    const timer = window.setTimeout(() => setStarting(false), LAUNCH_MAX_MS);
    return () => window.clearTimeout(timer);
  }, [starting]);

  const pct = progress(app);
  const label = starting ? "Startet …" : pct !== undefined ? `Lädt ${pct} %` : actionLabel(app);
  const facts: [string, string][] = [];
  if (app.minutes_playtime_forever) facts.push(["Spielzeit", playtime(app.minutes_playtime_forever)]);
  if (local?.bytes) facts.push(["Größe", sizeText(local.bytes)]);

  return (
    <GamePage
      name={app.display_name}
      heroes={heroUrls(app)}
      logos={logoUrls(app)}
      meta={statusText(app)}
      info={info}
      loading={loading}
      quiet={starting || isRunning(app)}
      buttons={
        <>
          <Btn main first onActivate={() => play(app)}>
            <span className={starting ? "hs-pulse" : ""}>{label}</span>
          </Btn>
          <Btn onActivate={() => (toggleFavorite(app), setFavorite(!favorite))}>{favorite ? "★  Favorit" : "☆  Favorit"}</Btn>
          <Btn onActivate={() => Navigation.Navigate(`/app/${app.appid}/controllerconfigurator`)}>Controller</Btn>
          <Btn onActivate={() => Navigation.Navigate(`/app/${app.appid}/properties`)}>Optionen</Btn>
          <Btn onActivate={onSteamPage}>Steam-Seite</Btn>
        </>
      }
      panels={
        <>
          {facts.length > 0 && (
            <div className="hs-panel hs-facts">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <b>{v}</b>
                  <span>{k}</span>
                </div>
              ))}
            </div>
          )}
          {!!local?.total && (
            <Focusable className="hs-panel hs-ach" focusClassName={FOCUSED} noFocusRing onActivate={() => Navigation.Navigate(`/library/app/${app.appid}/achievements/my/individual`)}>
              <div className="hs-achhead">
                <b>Erfolge</b>
                <span>
                  {local.achieved} von {local.total}
                </span>
              </div>
              <div className="hs-bar">
                <i style={{ width: `${(100 * local.achieved) / local.total}%` }} />
              </div>
              <div className="hs-icons">
                {local.latest.map((x) => (
                  <img key={x.strID} src={x.strImage} title={x.strName} />
                ))}
              </div>
            </Focusable>
          )}
        </>
      }
    />
  );
}

/** Zeigt unsere Seite, oder auf Wunsch die von Steam. */
export function DetailPage({ original }: { original: ReactNode }) {
  const { appid } = useParams<{ appid: string }>();
  const [steamFor, setSteamFor] = useState(() => (String(asking.appid) === appid ? appid : undefined));
  useEffect(() => void (asking.appid = undefined), []);
  const app = getApp(Number(appid));
  // Steam springt beim Start auf den Sammeleintrag; gemeint ist, was darin läuft.
  if (app?.display_name === ROM_LAUNCHER && started.page === "film") return <FilmPage />;
  if (app?.display_name === ROM_LAUNCHER && started.page === "stremio") return <FilmPage key="stremio" stremio />;
  if (app?.display_name === ROM_LAUNCHER && started.page === "tv") return tvPlace.guide ? <Home /> : <TvPage />;
  if (app?.display_name === ROM_LAUNCHER && started.page === "mediathek") return mediathekPlace.id ? <MediathekPage /> : rubrikPlace.from === "series" ? <SendungPage /> : rubrikPlace.from === "search" ? <SearchPage /> : <Home />;
  if (app?.display_name === ROM_LAUNCHER && place.rom) return <RomPage />;
  if (!app || steamFor === appid) return <>{original}</>;
  return <Detail key={appid} app={app} onSteamPage={() => setSteamFor(appid)} />;
}
