// Eigene Reiter im Steam-Fenster auf dem Desktop und was ihre Seiten gemeinsam haben: Kopf, Kacheln, Spielseite.
import { type CSSProperties, type ComponentType, type ReactNode, useEffect, useRef, useState } from "react";

import { NAMEN } from "./anstrich-namen";
import { type Root, createRoot } from "./Spielinfo";

declare const MainWindowBrowserManager: any;
declare const SteamUIStore: any;

const LOOK_MS = 400;
const LEAVE_MS = 1500;
/** So viele Kacheln kommen auf einmal; der Rest folgt beim Blättern. Manche Konsole hat Tausende Spiele. */
const STEP = 240;

export const go = (route: string) => SteamUIStore.WindowStore.SteamUIWindows[0].NavigateWithoutChangingFocus(route);
const place = () => MainWindowBrowserManager?.m_lastLocation;

/** Ein Bild, das auf den nächsten Ort ausweicht, wenn es das vorige nicht gibt. */
function Picture({ urls, className, lazy, otherwise, onState }: { urls: string[]; className?: string; lazy?: boolean; otherwise?: ReactNode; onState?: (waiting: boolean) => void }) {
  const [at, setAt] = useState(0);
  const url = urls[at];
  useEffect(() => void (url || onState?.(false)), [url]);
  if (!url) return <>{otherwise}</>;
  return <img key={url} className={className} src={url} loading={lazy ? "lazy" : undefined} onLoad={() => onState?.(false)} onError={() => setAt(at + 1)} />;
}

export interface Tile {
  key: string;
  name: string;
  below?: string;
  badge?: string;
  covers: string[];
  /** Das Cover passt nicht ins Format und wird ganz gezeigt. */
  whole?: boolean;
  onOpen: () => void;
}
function TileButton({ tile }: { tile: Tile }) {
  const [waiting, setWaiting] = useState(tile.covers.length > 0);
  return (
    <button type="button" className="hs-s-game" onClick={tile.onOpen}>
      <div className={`hs-s-cover ${waiting ? "hs-wait" : ""} ${tile.whole ? "hs-s-whole" : ""}`}>
        <Picture urls={tile.covers} lazy otherwise={tile.name} onState={setWaiting} />
        {tile.badge && <b>{tile.badge}</b>}
      </div>
      <div className="hs-s-name">{tile.name}</div>
      {tile.below && <div className="hs-s-store">{tile.below}</div>}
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

/** Kopf mit Auswahl und Suche, darunter die Kacheln. `tiles` fehlt, solange geladen wird. */
export function Overview<T extends string>(p: {
  title: string;
  choices: { id: T; label: string }[];
  chosen?: T;
  onChoose: (id: T) => void;
  text: string;
  onText: (text: string) => void;
  tiles?: Tile[];
  empty: string;
  /** Seitenverhältnis der Cover. */
  ratio?: number;
}) {
  const [count, setCount] = useState(STEP);
  const end = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const shown = p.tiles?.slice(0, count) ?? [];
  const more = shown.length < (p.tiles?.length ?? 0);
  useEffect(() => {
    setCount(STEP);
    page.current?.scrollTo(0, 0);
  }, [p.chosen, p.text]);
  useEffect(() => {
    if (!end.current) return;
    const seen = new IntersectionObserver((found) => found.some((f) => f.isIntersecting) && setCount((n) => n + STEP), { root: page.current, rootMargin: "1200px" });
    seen.observe(end.current);
    return () => seen.disconnect();
  }, [more, count]);
  return (
    <div className="hs-s-page" ref={page} style={{ "--hs-ratio": p.ratio ?? 2 / 3 } as CSSProperties}>
      <div className="hs-s-head">
        <h1>{p.title}</h1>
        <input type="text" placeholder="Suchen" value={p.text} onChange={(e) => p.onText(e.currentTarget.value)} />
        <div className="hs-s-choices">
          {p.choices.map(({ id, label }) => (
            <button type="button" key={id} className={id === p.chosen ? "hs-s-at" : ""} onClick={() => p.onChoose(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {!p.tiles && <Waiting />}
      {shown.length > 0 && (
        <div className="hs-s-grid">
          {shown.map((t) => (
            <TileButton key={t.key} tile={t} />
          ))}
        </div>
      )}
      {more && <div ref={end} />}
      {p.tiles?.length === 0 && <div className="hs-s-empty">{p.empty}</div>}
    </div>
  );
}

/** Eine Spielseite wie die von Steam: großes Bild, darauf das Logo, darunter Knöpfe und Angaben. Ohne Logo steht dort der Name. */
export function Sheet(p: { name: string; heroes: string[]; logos: string[]; back: string; onBack: () => void; buttons: ReactNode; children: ReactNode }) {
  return (
    <div className="hs-s-page">
      <div className="hs-s-hero">
        <Picture key={`bild ${p.heroes[0]}`} urls={p.heroes} />
        <button type="button" className="hs-s-button hs-s-back" onClick={p.onBack}>
          ‹ {p.back}
        </button>
        <Picture key={`logo ${p.logos[0]}`} className="hs-s-logo" urls={p.logos} otherwise={<h1>{p.name}</h1>} />
      </div>
      <div className="hs-s-detail">
        <div className="hs-s-act">{p.buttons}</div>
        {p.children}
      </div>
    </div>
  );
}

/** Setzt einen Reiter samt Seite in die Leiste dieses Fensters; zurück kommt, was ihn wieder entfernt. */
export function addTab(doc: Document, label: string, Page: ComponentType): () => void {
  const shown: { root?: Root; host?: Element; at?: string } = {};
  const tab = doc.createElement("button");
  tab.type = "button";
  tab.className = "hs-reiter";
  tab.textContent = label;

  const close = () => {
    shown.root?.unmount();
    if (shown.host) tab.parentElement?.classList.remove("hs-stores-open");
    tab.classList.remove("hs-reiter-open");
    shown.host?.remove();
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
    tab.classList.add("hs-reiter-open");
    Object.assign(shown, { root, host, at: place()?.key });
    root.render(<Page />);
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
