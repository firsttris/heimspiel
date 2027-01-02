// Der Reiter „Meine Stores“ im Steam-Fenster auf dem Desktop: die Spiele von Epic, GOG und Amazon, auch die noch nicht
// installierten. In Steams eigene Bibliothek kommen nur installierte; Hunderte leere Einträge wären dort nur im Weg.
import { useEffect, useMemo, useState } from "react";

import { Cell, ControllerCell } from "./Angaben";
import { NAMEN } from "./anstrich-namen";
import { sizeText } from "./details";
import { useInfo } from "./GamePage";
import type { Info } from "./info";
import { type Entry, SOURCE_NAMES, type Source, appidOf, cancelInstall, installGame, installOf, useFree, useLaufzeit } from "./laufzeit";
import { rank, words } from "./search";
import { Facts, type Root, createRoot } from "./Spielinfo";

declare const MainWindowBrowserManager: any;
declare const SteamUIStore: any;

const LOOK_MS = 400;
const LEAVE_MS = 1500;
const STORES: Source[] = ["epic", "gog", "amazon"];

const go = (route: string) => SteamUIStore.WindowStore.SteamUIWindows[0].NavigateWithoutChangingFocus(route);
const place = () => MainWindowBrowserManager?.m_lastLocation;

const ASSETS = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps";

/** Der Kopf wie auf Steams Spielseite: großes Bild, darauf das Logo; was es nicht gibt, ersetzt der Name. */
function Hero({ name, info, onBack }: { name: string; info?: Info; onBack: () => void }) {
  const steam = info?.steamId;
  const [art, setArt] = useState(steam ? `${ASSETS}/${steam}/library_hero.jpg` : undefined);
  const [logo, setLogo] = useState(!!steam);
  const picture = art ?? info?.hero;
  return (
    <div className="hs-s-hero">
      {picture && <img key={picture} src={picture} onError={() => setArt(undefined)} />}
      <button type="button" className="hs-s-button hs-s-back" onClick={onBack}>
        ‹ Meine Stores
      </button>
      {logo ? <img className="hs-s-logo" src={`${ASSETS}/${steam}/logo.png`} onError={() => setLogo(false)} /> : <h1>{name}</h1>}
    </div>
  );
}

function Detail({ entry, onBack }: { entry: Entry; onBack: () => void }) {
  const { install } = useLaufzeit();
  const { info, loading } = useInfo({ name: entry.name, entry });
  const free = useFree(entry.key);
  const appid = appidOf(entry);
  const { loads, busy, percent, label, error } = installOf(entry.key);

  // Fertig installiert: Ab jetzt hat das Spiel seine eigene Seite in Steam.
  useEffect(() => {
    if (appid) go(`/library/app/${appid}`);
  }, [appid]);

  return (
    <div className="hs-s-page">
      <Hero key={info?.steamId} name={entry.name} info={info} onBack={onBack} />
      <div className="hs-s-detail">
        <div className="hs-s-act">
          <button type="button" className="hs-s-button hs-s-main" disabled={busy} onClick={() => void installGame(entry)}>
            {label}
          </button>
          {loads && (
            <button type="button" className="hs-s-button" onClick={() => void cancelInstall()}>
              Abbrechen
            </button>
          )}
          {busy && (
            <div className="hs-s-bar">
              <i style={{ width: `${percent}%` }} />
            </div>
          )}
          <div className="hs-i-cells">
            <Cell title={SOURCE_NAMES[entry.source]}>{free > 0 ? `${sizeText(free)} frei` : "Nicht installiert"}</Cell>
            <ControllerCell info={info} />
          </div>
          {!busy && install?.state === "running" && <span className="hs-s-store">{install.name} wird gerade installiert</span>}
          {error !== undefined && <span className="hs-s-wrong">Installation fehlgeschlagen: {error}</span>}
        </div>
        <Facts info={info} loading={loading} />
      </div>
    </div>
  );
}

function Game({ entry, percent, onOpen }: { entry: Entry; percent?: number; onOpen: () => void }) {
  const [picture, setPicture] = useState<"loading" | "there" | "broken">(entry.cover ? "loading" : "broken");
  const badge = percent === undefined ? entry.gameId && "Installiert" : `${percent} %`;
  return (
    <button type="button" className="hs-s-game" onClick={onOpen}>
      <div className={`hs-s-cover ${picture === "loading" ? "hs-wait" : ""}`}>
        {picture === "broken" ? entry.name : <img src={entry.cover!} loading="lazy" onLoad={() => setPicture("there")} onError={() => setPicture("broken")} />}
        {badge && <b>{badge}</b>}
      </div>
      <div className="hs-s-name">{entry.name}</div>
      <div className="hs-s-store">{SOURCE_NAMES[entry.source]}</div>
    </button>
  );
}

/** So viele leere Plätze stehen da, bis die Liste kommt. */
const PLACES = Array.from({ length: 24 }, (_, i) => i);
const Waiting = () => (
  <div className="hs-s-grid">
    {PLACES.map((i) => (
      <div key={i}>
        <div className="hs-s-cover hs-wait" />
        <div className="hs-line hs-wait" />
      </div>
    ))}
  </div>
);

function emptyText(none: boolean): string {
  return none ? "Noch keine Spiele. Melde dich in Laufzeit bei Epic, GOG oder Amazon an, dann stehen sie hier." : "Nichts gefunden.";
}

function Stores() {
  const { entries, install, waiting } = useLaufzeit();
  const [store, setStore] = useState<Source>();
  const [text, setText] = useState("");
  const [open, setOpen] = useState<string>();
  const all = useMemo(() => entries.filter((e) => e.source !== "local").sort((a, b) => a.name.localeCompare(b.name, "de")), [entries]);
  const wanted = words(text);
  const shown = all.filter((e) => (!store || e.source === store) && (!wanted || rank(words(e.name), wanted) !== undefined));
  const entry = all.find((e) => e.key === open);
  const choices: { id?: Source; label: string }[] = [{ label: "Alle" }, ...STORES.map((id) => ({ id, label: SOURCE_NAMES[id] }))];
  return (
    <>
      <div className="hs-s-page">
        <div className="hs-s-head">
          <h1>Meine Stores</h1>
          {choices.map(({ id, label }) => {
            const count = id ? all.filter((e) => e.source === id).length : all.length;
            return (
              count > 0 && (
                <button type="button" key={label} className={id === store ? "hs-s-at" : ""} onClick={() => setStore(id)}>
                  {label} {count}
                </button>
              )
            );
          })}
          <input type="text" placeholder="Suchen" value={text} onChange={(e) => setText(e.currentTarget.value)} />
        </div>
        {waiting && !all.length && <Waiting />}
        {shown.length > 0 && (
          <div className="hs-s-grid">
            {shown.map((e) => {
              const appid = appidOf(e);
              const percent = install?.key === e.key && install.state === "running" ? install.percent : undefined;
              return <Game key={e.key} entry={e} percent={percent} onOpen={() => (appid ? go(`/library/app/${appid}`) : setOpen(e.key))} />;
            })}
          </div>
        )}
        {!shown.length && !(waiting && !all.length) && <div className="hs-s-empty">{emptyText(!all.length)}</div>}
      </div>
      {entry && <Detail key={entry.key} entry={entry} onBack={() => setOpen(undefined)} />}
    </>
  );
}

/** Setzt den Reiter in die Leiste dieses Fensters; zurück kommt, was ihn wieder entfernt. */
export function addStores(doc: Document): () => void {
  const shown: { root?: Root; host?: Element; at?: string } = {};
  const tab = doc.createElement("button");
  tab.type = "button";
  tab.className = "hs-reiter";
  tab.textContent = "Meine Stores";

  const close = () => {
    shown.root?.unmount();
    shown.host?.remove();
    tab.parentElement?.classList.remove("hs-stores-open");
    shown.root = shown.host = shown.at = undefined;
  };
  const open = async () => {
    if (shown.host) return;
    // Steams Store ist ein eigenes Fenster über allem; erst in der Bibliothek ist die Fläche frei.
    if (!/^\/library/.test(place()?.pathname)) {
      go("/library/home");
      const until = Date.now() + LEAVE_MS;
      while (!/^\/library/.test(place()?.pathname) && Date.now() < until) await new Promise((r) => window.setTimeout(r, 30));
    }
    // Unter Menü und Reitern liegt genau eine Fläche.
    const area = tab.parentElement?.parentElement?.parentElement?.nextElementSibling;
    if (!area || shown.host) return;
    const host = doc.createElement("div");
    host.className = "hs-stores";
    const root = createRoot(host);
    if (!root) return;
    area.append(host);
    tab.parentElement!.classList.add("hs-stores-open");
    Object.assign(shown, { root, host, at: place()?.key });
    root.render(<Stores />);
  };
  // Ein anderer Reiter führt manchmal dorthin, wo man schon ist; das meldet Steam nicht.
  const other = (e: Event) => tab.parentElement?.contains(e.target as Node) && !tab.contains(e.target as Node) && close();
  const look = () => {
    const bar = doc.querySelector(`.${NAMEN.ReiterLeiste}`);
    if (bar && tab.parentElement !== bar) bar.append(tab);
    if (shown.host && (place()?.key !== shown.at || !shown.host.isConnected)) close();
  };
  tab.addEventListener("click", open);
  doc.addEventListener("click", other, true);
  look();
  const timer = window.setInterval(look, LOOK_MS);
  return () => {
    window.clearInterval(timer);
    doc.removeEventListener("click", other, true);
    close();
    tab.remove();
  };
}
