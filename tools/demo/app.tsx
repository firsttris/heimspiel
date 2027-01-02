// Die Demo: die echte Oberfläche aus src/ in einem gewöhnlichen Browser, mit erfundenen Spielen, Filmen und Sendern.
// Darum herum nur, was auf dem Gerät Steam stellt: das Suchfeld, die Tastenhinweise unten und das Menü der Steam-Taste.
import "./steam-attrappe";

import { Fragment, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

import plugin from "../../src/index";
import { patches, routes } from "./decky-api";
import { Focusable, GamepadButton, Params, hints, history, onFocusMoved, press, submitSearch, useLocation } from "./decky-ui";
import { SteamMenu } from "./steam-menue";

const KEYS: Record<string, number> = {
  ArrowUp: GamepadButton.DIR_UP,
  ArrowDown: GamepadButton.DIR_DOWN,
  ArrowLeft: GamepadButton.DIR_LEFT,
  ArrowRight: GamepadButton.DIR_RIGHT,
  Enter: GamepadButton.OK,
  Escape: GamepadButton.CANCEL,
  Backspace: GamepadButton.CANCEL,
  x: GamepadButton.SECONDARY,
  y: GamepadButton.OPTIONS,
  m: GamepadButton.START,
  q: GamepadButton.BUMPER_LEFT,
  e: GamepadButton.BUMPER_RIGHT,
  z: GamepadButton.TRIGGER_LEFT,
  c: GamepadButton.TRIGGER_RIGHT,
  Tab: GamepadButton.SELECT,
};

const LABELS: Record<number, string> = {
  [GamepadButton.OK]: "A",
  [GamepadButton.CANCEL]: "B",
  [GamepadButton.SECONDARY]: "X",
  [GamepadButton.OPTIONS]: "Y",
  [GamepadButton.START]: "☰",
  [GamepadButton.SELECT]: "⧉",
  [GamepadButton.TRIGGER_RIGHT]: "L2 R2",
};

/** Auf dem Gerät zeigt Steam unten, was die Tasten tun. */
function Footer() {
  const [list, setList] = useState(hints);
  useEffect(() => onFocusMoved(() => setList(hints())), []);
  return (
    <footer>
      {list.map(([button, label]) => (
        <span key={button}>
          <b>{LABELS[button]}</b>
          {label}
        </span>
      ))}
    </footer>
  );
}

/** Steams Suchfeld; Heimspiel zieht ihm sein Aussehen an. */
function Header() {
  const [text, setText] = useState(() => (window as any).searchstore.GetSearchText().Value);
  useEffect(() => {
    const sub = (window as any).searchstore.GetSearchText().Subscribe(() => setText((window as any).searchstore.GetSearchText().Value));
    return () => void sub.Unsubscribe();
  }, []);
  return (
    <div id="header">
      <div>
        <div />
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="M15.5 15.5 21 21" strokeLinecap="round" />
        </svg>
        <input type="search" value={text} placeholder="Suchen" onChange={(e) => (window as any).searchstore.SetSearchText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submitSearch()} />
      </div>
    </div>
  );
}

function Page(): ReactNode {
  const { pathname } = useLocation();
  const game = /^\/library\/app\/(-?\d+)/.exec(pathname);
  const patched = (path: string) => patches.get(path)?.({ children: <div /> }).children;
  if (pathname === "/library/home") return patched("/library/home");
  if (pathname === "/search")
    return (
      <>
        {patched("/search")}
        <Header />
      </>
    );
  if (game) return <Params.Provider value={{ appid: game[1] }}>{patched("/library/app/:appid")}</Params.Provider>;
  return routes.get(pathname)?.() ?? null;
}

function App() {
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT" && !["Enter", "Escape", "ArrowDown"].includes(e.key)) return;
      const button = KEYS[e.key];
      if (e.key === "h") return setMenu((m) => !m);
      if (e.key === "s") return (e.preventDefault(), history.push("/search"));
      if (!button) return;
      e.preventDefault();
      if ((e.target as HTMLElement).tagName === "INPUT") {
        (e.target as HTMLElement).blur();
        if (e.key === "Enter") return submitSearch();
      }
      press(button);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <>
      {/* Beim Verlassen einer Seite soll sie ganz neu entstehen, wie bei Steam. */}
      <Focusable className="demo-page" onCancelButton={() => history.back()}>
        <Fragment key={pathname}>
          <Page />
        </Fragment>
      </Focusable>
      <Footer />
      {menu && <SteamMenu onClose={() => setMenu(false)} />}
    </>
  );
}

const style = document.createElement("style");
style.textContent = `
.demo-scrim { position: fixed; z-index: 50; inset: 0; background: #0007; }
html, body { margin: 0; height: 100%; overflow: hidden; background: #0b0b0d; color: #f4f1ee; font-family: "Motiva Sans", Inter, "Noto Sans", sans-serif; }
#header { position: fixed; top: 1.2vh; left: 30vw; right: 30vw; height: 6vh; z-index: 5; }
#header > div { position: relative; height: 100%; }
#header > :first-child > div:first-child { position: absolute; inset: 0; }
#header svg { position: absolute; top: 1.6vh; width: 2.8vh; height: 2.8vh; }
#header input { position: absolute; inset: 0 2vh 0 7vh; width: calc(100% - 9vh); background: none; border: 0; outline: 0; font: inherit; font-size: 2.4vh; }
footer { position: fixed; z-index: 40; right: 0; bottom: 0; left: 0; height: 40px; display: flex; justify-content: flex-end; align-items: center; gap: 26px; padding: 0 28px; background: #0b0b0d; font-size: 15px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #cfc9c4; }
footer span { display: flex; align-items: center; gap: 9px; }
footer b { box-sizing: border-box; min-width: 24px; height: 24px; padding: 0 7px; display: grid; place-items: center; border-radius: 12px; background: #f4f1ee; color: #0b0b0d; font-size: 13px; letter-spacing: 0; }
`;
document.head.append(style);

plugin();
createRoot(document.getElementById("root")!).render(<App />);
Object.assign(window, { demo: { history, press } });
