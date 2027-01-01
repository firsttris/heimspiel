// Das Menü der Steam-Taste. Im Spiel und ohne Spiel in unserem Aussehen; die Knöpfe bleiben die von Steam, samt
// Übersetzung und Rückfrage beim Beenden. Findet sich nach einem Steam-Update etwas nicht wieder, bleibt Steams Menü.
import { Focusable, Navigation, Router, findInReactTree, getReactRoot } from "@decky/ui";
import { type ReactElement, type ReactNode, cloneElement, isValidElement, useEffect, useState } from "react";
import { FaCog, FaDownload, FaHome, FaPowerOff, FaYoutube } from "react-icons/fa";
import { SiNetflix } from "react-icons/si";

import { Art, FOCUSED, Fallback } from "./common";
import { started } from "./start";
import { type App, NETFLIX, PRIME, ROM_LAUNCHER, YOUTUBE, coverUrls, getApp, heroUrls } from "./steam";

declare const SteamUIStore: any;

type El = ReactElement<any>;
type Component = (props: any) => ReactNode;

/** Wickelt Steams Bauteil ein: Es läuft wie immer, `change` baut nur das Ergebnis um. Je Bauteil gibt es eine Hülle. */
const wrapped = new Map<Component, Component>();
function wrap(type: unknown, change: (out: El, props: any) => ReactNode): Component | undefined {
  if (typeof type !== "function") return undefined;
  const inner = type as Component;
  let outer = wrapped.get(inner);
  if (!outer) {
    outer = (props) => {
      const out = inner(props);
      if (!isValidElement(out)) return out;
      try {
        return change(out as El, props) ?? out;
      } catch (e) {
        console.error("[heimspiel] Steam-Menü", e);
        return out;
      }
    };
    wrapped.set(inner, outer);
  }
  return outer;
}
const rewrap = (el: El, change: (out: El, props: any) => ReactNode): El => {
  const Type = wrap(el.type, change);
  return Type ? <Type key={el.key} {...el.props} /> : el;
};
const list = (children: unknown): any[] => (Array.isArray(children) ? children.flat(9) : [children]).filter(Boolean);
const byKey = (items: any[], key: string) => items.find((i) => i?.key === key) as El | undefined;

const css = `
.hsm { --hs-acc: #ff6a1f; box-sizing: border-box; width: 47vh !important; height: 100vh !important; margin: 0 !important; padding: 0 3vh 2.4vh !important;
  display: flex; flex-direction: column; justify-content: flex-start !important; flex-shrink: 0; overflow: hidden;
  background: #0b0b0d !important; border: none !important; color: #f4f1ee; box-shadow: 0 0 8vh #000;
  opacity: 1 !important; transform: none !important; }
.hsm::before { display: none; }
.hsm-home { transform: translateX(-100%) !important; transition: transform 0.3s cubic-bezier(0.16, 0.86, 0.43, 0.99) !important; }
.hsm-home.hsm-open { transform: none !important; }
.hsm-head { display: flex; justify-content: space-between; align-items: center; padding: 4vh 0.5vh 3.4vh; font-size: 3.1vh; font-weight: 700; }
.hsm-head b { font-size: 2.3vh; font-weight: 500; color: #b9b2ac; }
.hsm-line { height: 1px; flex-shrink: 0; background: #ffffff1c; margin: 1.5vh 0; }
.hsm-end { margin-top: auto; }
.hsm div:has(> [role=menuitem]) { width: 100%; height: auto; overflow: visible; }
.hsm [role=menuitem], .hsm-do { box-sizing: border-box; display: flex; align-items: center; width: 100% !important; height: 6vh !important; margin: 0 0 0.6vh !important; padding: 0 2.1vh !important;
  border-radius: 1.4vh; background: none !important; color: #ddd7d2 !important; font-size: 2.2vh !important; line-height: 1.2; transform: none !important; animation: none !important; outline: none !important; }
.hsm [role=menuitem] > div:last-child { color: inherit !important; font-size: inherit !important; padding: 0; margin-left: 1.9vh; }
.hsm [role=menuitem] > div:nth-last-child(2) { width: 2.6vh; height: 2.6vh; margin: 0 !important; color: inherit !important; display: flex; align-items: center; justify-content: center; }
.hsm [role=menuitem] svg { width: 100%; height: 100%; }
.hsm [role=menuitem] > div:nth-last-child(3), .hsm-do > div { display: none; }
.hsm-small [role=menuitem] { height: 5.2vh !important; font-size: 2vh !important; color: #a39d98 !important; }
.hsm-end [role=menuitem], .hsm-do.hsm-big { background: #232124 !important; color: #f4f1ee !important; font-weight: 600; }
.hsm-do.hsm-big { margin-bottom: 1.2vh !important; }
.hsm [role=menuitem].gpfocus, .hsm-do.gpfocus, .hsm-row > div.${FOCUSED} { background: var(--hs-acc) !important; color: #140800 !important; font-weight: 700; box-shadow: none !important; }
.hsm-right .hsm-active:not(.gpfocus) { background: #232124 !important; color: var(--hs-acc) !important; }
.hsm-art { position: relative; flex-shrink: 0; height: 27vh; margin: 0 -3vh; overflow: hidden; -webkit-mask-image: linear-gradient(#000 45%, transparent); }
.hsm-brand { margin-bottom: 2vh; display: grid; place-items: center; font-size: 15vh; line-height: 1; -webkit-mask-image: none; }
.hsm-youtube { color: #ff0033; background: radial-gradient(#ff003326, transparent 65%); }
.hsm-netflix { color: #e50914; background: radial-gradient(#e5091426, transparent 65%); }
.hsm-prime { color: #1a98ff; background: radial-gradient(#1a98ff26, transparent 65%); font-size: 5.6vh; letter-spacing: -0.03em; }
.hsm-art img { width: 100%; height: 100%; object-fit: cover; object-position: 26% 20%; }
.hsm-logo { -webkit-mask-image: none; }
.hsm-logo img { box-sizing: border-box; padding: 5vh 9vh 7vh; object-fit: contain; object-position: center; }
.hsm-name { position: relative; flex-shrink: 0; margin: -3.4vh 0 2.4vh; font-size: 3.4vh; line-height: 1.15; font-weight: 700; text-shadow: 0 0.2vh 1.4vh #000; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.hsm > div:has(> .hsm-list) { flex: 1 1 0 !important; min-height: 0; margin: 0 !important; height: auto !important; width: auto !important; display: flex; flex-direction: column; }
.hsm-list { margin: 0 -1vh; padding: 1vh; width: auto !important; min-height: 0; overflow: hidden auto; }
.hsm-row { display: flex; gap: 1.2vh; margin-top: auto; padding-top: 1.4vh; }
.hsm-row > div { flex: 1; height: 6.9vh; display: flex; align-items: center; justify-content: center; border-radius: 1.4vh; background: #19181a; color: #ddd7d2; font-size: 2.8vh; }
.hsm-game { background: none !important; margin: 0 !important; height: 100vh !important; }
.hsm-game > div > div:last-child { transition: opacity 0.3s; }
.hsm-game:not(.hsm-right) > div > div:last-child { opacity: 0; }
.hsm-game.hsm-right > div > div:last-child { box-sizing: border-box; padding: 40px 0; background: #0b0b0df5 !important; }
`;
/** Fürs Hauptfenster. Am Platzhalter misst Steam, wie breit das Menü wird; der Rest sind Rückfragen und Auswahllisten. */
const cssMain = `
#MainNavMenu-Rest > div:first-child > div { min-width: 53vh; }
.GenericConfirmDialog { background: #161518 !important; border: none !important; border-radius: 2vh !important; box-shadow: 0 2vh 8vh #000; }
.GenericConfirmDialog .DialogButton { border-radius: 1.4vh !important; background: #2a282c !important; color: #f4f1ee !important; font-weight: 600; }
.BasicUIContextMenu, .BasicUIContextMenu > div { background: none !important; border: none !important; box-shadow: none !important; height: auto !important; }
.BasicUIContextMenu [role=menu] { height: auto !important; background: #161518 !important; border: none !important; border-radius: 2vh !important; padding: 1vh !important; box-shadow: 0 2vh 8vh #000; overflow: hidden; }
.BasicUIContextMenu [role=menu]::before, .BasicUIContextMenu [role=menu]::after { display: none !important; }
.BasicUIContextMenu .contextMenuItem { margin: 0 !important; background: none !important; color: #ddd7d2 !important; border-radius: 1.4vh !important; }
.BasicUIContextMenu [role=separator] { height: 1px !important; margin: 0.8vh 1.4vh !important; background: #ffffff1c !important; }
.GenericConfirmDialog .DialogButton.gpfocus, .BasicUIContextMenu .contextMenuItem.gpfocus { background: #ff6a1f !important; color: #140800 !important; font-weight: 700; }
`;
const STYLE_ID = "heimspiel-menue";

function Clock() {
  const now = () => new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  const [time, setTime] = useState(now);
  useEffect(() => {
    const timer = window.setInterval(() => setTime(now()), 5000);
    return () => window.clearInterval(timer);
  }, []);
  return <b>{time}</b>;
}

/** Alles, was über unseren einen Eintrag läuft, heißt für Steam gleich. */
const nameOf = (app: App) => (app.display_name === ROM_LAUNCHER && started.name) || app.display_name;
const gameItem = (el: El) => rewrap(el, (o, { app }) => cloneElement(o, { label: nameOf(app) }));

/** Was man hier selten braucht, steht klein darunter; Unbekanntes bleibt bei den großen. */
const SMALL = ["library", "store", "chat"];
const FIRST = ["home", "downloads", "media", "settings"];

function homeMenu(out: El, props: any): ReactNode {
  const items = list(out.props.children);
  const home = byKey(items, "home");
  const power = byKey(items, "power");
  if (!home || !power) return out;
  const small = SMALL.map((k) => byKey(items, k)).filter(Boolean);
  const first = FIRST.map((k) => byKey(items, k)).filter(Boolean);
  const rest = items.filter((i) => i.key !== null && i !== power && !small.includes(i) && !first.includes(i));
  return cloneElement(out, { className: `${out.props.className} hsm hsm-home ${props.menuOpen ? "hsm-open" : ""}` }, (
    <>
      <div className="hsm-head">Heimspiel<Clock /></div>
      {rest.filter((i) => i.props.app || i.props.stream).map((i) => (i.props.app ? gameItem(i) : i))}
      {first}
      {rest.filter((i) => !(i.props.app || i.props.stream) && i.props.label)}
      {small.length > 0 && <div className="hsm-line" />}
      <div className="hsm-small">{small}</div>
      <div className="hsm-end">{power}</div>
    </>
  ));
}

/** Beim Öffnen steht die Auswahl immer auf „Weiterspielen“, auch wenn man zuletzt woanders war. */
const resumeRef: { current: any } = { current: undefined };
function FocusOnOpen({ open }: { open: boolean }) {
  useEffect(() => {
    if (!open) return;
    const take = () => {
      // Über einem fremden Fenster wird Steams Auswahl sonst erst mit dem nächsten Tastendruck sichtbar.
      (window as any).FocusNavController?.FindAnActiveContext?.();
      resumeRef.current?.TakeFocus?.();
    };
    take();
    const timer = window.setTimeout(take, 250);
    return () => window.clearTimeout(timer);
  }, [open]);
  return null;
}

const go = (path: string) => () => {
  Navigation.CloseSideMenus();
  Navigation.Navigate(path);
};
/** Hinter dem letzten Symbol geht es nicht weiter, sonst landete man rechts bei den Controllern. */
const Icon = ({ last, onActivate, children }: { last?: boolean; onActivate: (e: any) => void; children: ReactNode }) => (
  <Focusable {...(last ? { onMoveRight: () => true } : {})} focusClassName={FOCUSED} noFocusRing onActivate={onActivate}>{children}</Focusable>
);

/** Streaming-Seiten haben kein Titelbild, sie zeigen ihr Logo. */
const BRANDS = { youtube: <FaYoutube />, netflix: <SiNetflix />, prime: <b>prime video</b> };
const brandOf = (name: string): keyof typeof BRANDS | undefined => (YOUTUBE.test(name) ? "youtube" : NETFLIX.test(name) ? "netflix" : PRIME.test(name) ? "prime" : undefined);

/** Die Spalte mit dem laufenden Spiel. */
function gameColumn(out: El, { app }: { app: App }): ReactNode {
  const parts = list(out.props.children);
  const box = parts[parts.length - 1] as El;
  const actions = list(box?.props?.children);
  const resume = byKey(actions, "resume");
  const exit = byKey(actions, "exit");
  if (!resume || !exit) return out;
  const own = app.display_name === ROM_LAUNCHER;
  const brand = own ? undefined : brandOf(app.display_name);
  const watching = !!brand || (own && !!started.page && started.page !== "rom");
  const more = watching ? [] : actions.filter((a) => a !== resume && a !== exit);
  const overview = getApp(app.appid) ?? app;
  const action = (el: El, extra: object = {}, big = false) => cloneElement(el, { className: `hsm-do ${big ? "hsm-big" : ""} ${el.props.active ? "hsm-active" : ""}`, ...extra });
  return cloneElement(out, { className: `${out.props.className} hsm` }, (
    <>
      {brand ? <div className={`hsm-art hsm-brand hsm-${brand}`}>{BRANDS[brand]}</div>
        : <div className={`hsm-art ${watching && started.page === "tv" ? "hsm-logo" : ""}`}><Art urls={[...heroUrls(overview), ...coverUrls(overview)]} /></div>}
      {!brand && <div className="hsm-name">{nameOf(app)}</div>}
      {/* Alles in Steams Liste: Sie springt am Ende wieder nach oben, was darunter stünde, erreichte man nicht. */}
      {cloneElement(box, {}, (
        <><div className="hsm-list">
          {action(resume, { preferredFocus: true, navRef: resumeRef, text: watching ? "Weiterschauen" : "Weiterspielen" }, true)}
          {action(exit, watching ? { text: "Beenden" } : {}, true)}
          {more.length > 0 && <div className="hsm-line" />}
          {more.map((a) => (a.props.text ? action(a) : a))}
        </div>
        <Focusable className="hsm-row" flow-children="row">
          <Icon onActivate={go("/library/home")}><FaHome /></Icon>
          <Icon onActivate={go("/downloads")}><FaDownload /></Icon>
          <Icon onActivate={go("/settings")}><FaCog /></Icon>
          <Icon last onActivate={(e) => SteamUIStore.OpenPowerMenu(e.currentTarget ?? e.target)}><FaPowerOff /></Icon>
        </Focusable>
        </>
      ))}
    </>
  ));
}

/** Rechts neben der Spalte stehen Controller, Notizen und Aufnahme, sobald man sie öffnet. */
const RIGHT = 2;
function gameControls(out: El, props: any): ReactNode {
  const row = out.props.children as El;
  const inner = row?.props?.children as El;
  // Entweder direkt oder in einem eigenen Verlauf der Seiten.
  const holder = inner?.props?.app ? (inner.props.children as El) : inner;
  const parts = holder?.props?.children;
  if (!Array.isArray(parts)) return out;
  const column = parts.findIndex((p: any) => p?.props?.navRef && p.props.app);
  if (column < 0) return out;
  const next = cloneElement(holder, {}, ...parts.map((p: any, i: number) => (i === column ? rewrap(p, gameColumn) : p)));
  const right = props.focusedColumn === RIGHT;
  return cloneElement(out, { className: `${out.props.className} hsm-game ${right ? "hsm-right" : ""}` }, (
    <>
      <FocusOnOpen open={!!props.visible} />
      {cloneElement(row, {}, holder === inner ? next : cloneElement(inner, {}, next))}
    </>
  ));
}

function menu(out: El): ReactNode {
  const holder = out.props.children as El;
  const parts = list(holder?.props?.children);
  const main = parts.find((p) => p.props && "menuOpen" in p.props);
  if (!main) return out;
  const game = parts.find((p) => p.props?.app);
  // Laufen mehrere, muss man wählen können: Dann steht Steams Liste da.
  const single = game && parts.length === 2 && (SteamUIStore.RunningApps?.length ?? 1) === 1;
  const content = single ? rewrap(game, (o) => rewrap(o, gameControls)) : <>{rewrap(main, homeMenu)}{parts.filter((p) => p !== main)}</>;
  return cloneElement(out, {}, cloneElement(holder, {}, <Fallback fallback={holder.props.children}><style>{css}</style>{content}</Fallback>));
}

let restore: (() => void) | undefined;
let timer: number | undefined;

/** Das eingehängte Bauteil merkt sich Steams eigenes: So findet auch ein neu geladenes Plugin dorthin zurück. */
type Hooked = Component & { steam?: Component };
function menuNodes(): any[] {
  const root = getReactRoot(document.getElementById("root") as any);
  const node = root && (findInReactTree(root, (n: any) => n?.memoizedProps?.navID === "MainNavMenuContainer") as any)?.return;
  return [node, node?.alternate].filter(Boolean);
}
function steams(type: Hooked): Component {
  while (type.steam) type = type.steam;
  return type;
}

function hook(): boolean {
  const nodes = menuNodes();
  const doc: Document | undefined = (Router.WindowStore?.GamepadUIMainWindowInstance as any)?.BrowserWindow?.document;
  if (!nodes.length || !doc || typeof nodes[0].type !== "function") return false;
  const original = steams(nodes[0].type);
  const Menu = wrap(original, menu) as Hooked;
  Menu.steam = original;
  for (const n of nodes) n.type = Menu;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = cssMain;
  doc.getElementById(STYLE_ID)?.remove();
  doc.head.append(style);
  restore = () => {
    for (const n of menuNodes()) if (n.type?.steam) n.type = steams(n.type);
    style.remove();
  };
  return true;
}

export function startMenue(tries = 40) {
  stopMenue();
  try {
    if (hook()) return;
  } catch (e) {
    console.error("[heimspiel] Steam-Menü", e);
  }
  if (tries > 0) timer = window.setTimeout(() => startMenue(tries - 1), 1500);
}
export function stopMenue() {
  window.clearTimeout(timer);
  restore?.();
  restore = undefined;
  wrapped.clear();
}
