import { Focusable, Navigation, useParams } from "@decky/ui";
import { ReactNode, useEffect, useRef, useState } from "react";

import { Art, Btn, FOCUSED } from "./common";
import { Local, Store, loadLocal, loadStore, sizeText } from "./details";
import { App, actionLabel, getApp, heroUrls, isFavorite, isShortcut, logoUrls, onLaunch, play, progress, statusText, toggleFavorite } from "./steam";
import { CSS } from "./styles";

const REFRESH_MS = 1000;
const LAUNCH_MAX_MS = 60000;

function Detail({ app, onSteamPage }: { app: App; onSteamPage: () => void }) {
  const [local, setLocal] = useState<Local>();
  const [store, setStore] = useState<Store>();
  const [shot, setShot] = useState<string>();
  const [starting, setStarting] = useState(false);
  const [favorite, setFavorite] = useState(() => isFavorite(app));
  const [, tick] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const buttons = useRef<any>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => buttons.current?.TakeFocus?.(), 40);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    loadLocal(app).then((x) => alive && setLocal(x), (e) => console.error("[heimspiel]", e));
    loadStore(app).then((x) => alive && setStore(x), (e) => console.error("[heimspiel]", e));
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

  // Ein ausgewählter Screenshot wird zum Hintergrund.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const observer = new MutationObserver(() => {
      const f = el.querySelector<HTMLElement>(`.hs-shot.${FOCUSED}`);
      setShot(f?.dataset.full);
      f?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
    });
    observer.observe(el, { subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const pct = progress(app);
  const label = starting ? "Startet …" : pct !== undefined ? `Lädt ${pct} %` : actionLabel(app);
  const facts: [string, string][] = [];
  if (app.minutes_playtime_forever) facts.push(["Spielzeit", `${Math.max(1, Math.round(app.minutes_playtime_forever / 60))} Std.`]);
  if (app.review_percentage_with_bombs) facts.push(["Positiv bewertet", `${app.review_percentage_with_bombs} %`]);
  if (app.metacritic_score) facts.push(["Metacritic", String(app.metacritic_score)]);
  if (local?.bytes) facts.push(["Größe", sizeText(local.bytes)]);

  return (
    <div className={`hs-root hs-detail ${shot ? "hs-looking" : ""}`} ref={root}>
      <style>{CSS}</style>
      <div className="hs-back">
        <div className="hs-full"><Art urls={heroUrls(app)} /></div>
        {shot && <div className="hs-full hs-shotback" key={shot}><Art urls={[shot]} /></div>}
        <div className="hs-dshade" />
      </div>
      <Focusable className="hs-dcontent" flow-children="column">
        <div className="hs-dhead">
          <Art className="hs-logo" urls={logoUrls(app)} fallback={<div className="hs-title">{app.display_name}</div>} />
          <div className="hs-meta">{statusText(app)}</div>
          {store?.text && <div className="hs-text">{store.text}</div>}
          {!!store?.tags.length && (
            <div className="hs-chips">{store.tags.map((t): ReactNode => <span key={t}>{t}</span>)}</div>
          )}
        </div>
        <Focusable className="hs-buttons" flow-children="row" {...({ navRef: buttons } as any)}>
          <Btn main first onActivate={() => play(app)}>
            <span className={starting ? "hs-pulse" : ""}>{label}</span>
          </Btn>
          <Btn onActivate={() => (toggleFavorite(app), setFavorite(!favorite))}>{favorite ? "★  Favorit" : "☆  Favorit"}</Btn>
          <Btn onActivate={() => Navigation.Navigate(`/app/${app.appid}/controllerconfigurator`)}>Controller</Btn>
          <Btn onActivate={() => Navigation.Navigate(`/app/${app.appid}/properties`)}>Optionen</Btn>
          <Btn onActivate={onSteamPage}>Steam-Seite</Btn>
        </Focusable>
        <Focusable className="hs-lower" flow-children="row">
          {facts.length > 0 && (
            <div className="hs-panel hs-facts">
              {facts.map(([k, v]) => <div key={k}><b>{v}</b><span>{k}</span></div>)}
            </div>
          )}
          {!!local?.total && (
            <Focusable
              className="hs-panel hs-ach"
              focusClassName={FOCUSED}
              noFocusRing
              onActivate={() => Navigation.Navigate(`/library/app/${app.appid}/achievements/my/individual`)}
            >
              <div className="hs-achhead"><b>Erfolge</b><span>{local.achieved} von {local.total}</span></div>
              <div className="hs-bar"><i style={{ width: `${(100 * local.achieved) / local.total}%` }} /></div>
              <div className="hs-icons">{local.latest.map((x) => <img key={x.strID} src={x.strImage} title={x.strName} />)}</div>
            </Focusable>
          )}
          {!!store?.shots.length && (
            <Focusable className="hs-shots" flow-children="row">
              {store.shots.map((s) => (
                <Focusable key={s.full} className="hs-shot" focusClassName={FOCUSED} noFocusRing onActivate={() => {}} {...({ "data-full": s.full } as any)}>
                  <img src={s.small} draggable={false} />
                </Focusable>
              ))}
            </Focusable>
          )}
          {isShortcut(app) && !facts.length && <div className="hs-panel hs-note">Dieses Spiel kommt nicht aus dem Steam-Shop.</div>}
        </Focusable>
      </Focusable>
    </div>
  );
}

/** Zeigt unsere Seite, oder auf Wunsch die von Steam. */
export function DetailPage({ original }: { original: ReactNode }) {
  const { appid } = useParams<{ appid: string }>();
  const [steamFor, setSteamFor] = useState<string>();
  const app = getApp(Number(appid));
  if (!app || steamFor === appid) return <>{original}</>;
  return <Detail key={appid} app={app} onSteamPage={() => setSteamFor(appid)} />;
}
