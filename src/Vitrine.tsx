import { Focusable, GamepadButton, GamepadEvent } from "@decky/ui";
import { ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { bar, onUp, upward, useContent } from "./Bar";
import { FOCUSED } from "./common";
import { again, engineFor, isStopped, listen, release, stopRegal, way } from "./Regal";
import { MAKERS } from "./konsolen";
import type { Held, Regal as Engine, Setup } from "./regal/types";
import { App, play, statusText } from "./steam";
import { CSS } from "./styles";

/** So lange fährt die Kamera auf die Konsole zu, bevor ihr Regal erscheint; auf dessen Liste wartet sie höchstens so lange. */
const DRIVE_MS = 480;
const LIST_MS = 1500;
const pause = (ms: number) => new Promise((done) => window.setTimeout(done, ms));

interface Props {
  apps: App[];
  start?: number;
  onPick: (appid: number) => void;
  onLayout: () => void;
  /** Die Vitrine ließ sich nicht aufbauen. */
  onFail: () => void;
  onButtonDown: (e: GamepadEvent) => void;
  tabs: ReactNode;
}

/** Die Konsolen in 3D in einem Schrank, nach Hersteller und Jahr. */
export function Vitrine({ apps: all, start, onPick, onLayout, onFail, onButtonDown, tabs }: Props) {
  const apps = useMemo(() => {
    const rank = (a: App) => (MAKERS.indexOf(a.own!.exhibit!.group!) + MAKERS.length + 1) % (MAKERS.length + 1);
    return all.filter((a) => a.own?.exhibit).sort((a, b) => rank(a) - rank(b) || (a.own!.year ?? 9999) - (b.own!.year ?? 9999));
  }, [all]);
  const nav = useRef<any>(null);
  const host = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<Engine>();
  const [shown, setShown] = useState(() => way.inside && !isStopped());
  const leaving = useRef(false);
  /** Mit A nach vorn geholt; beim Blättern steht die Konsole nur im Licht. */
  const [front, setFront] = useState(false);
  const [round, setRound] = useState(0);
  const [held, setHeld] = useState<Held>();
  const at = useRef(
    Math.max(
      0,
      apps.findIndex((a) => a.appid === start),
    ),
  );
  const ids = apps.map((a) => a.appid).join();

  useLayoutEffect(() => {
    const place = host.current;
    const view = place?.ownerDocument.defaultView as Setup["view"] | null;
    if (!place || !view) return;
    let made: Engine | undefined;
    let alive = true;
    const fail = (e: unknown) => {
      console.error("[heimspiel] Vitrine", e);
      stopRegal();
      if (alive) onFail();
    };
    // Beim Neuladen des Plugins räumt es selbst auf; das ist kein Fehler.
    const lost = () => {
      if (!alive || isStopped()) return;
      if (!again()) return onFail();
      setEngine(undefined);
      setRound((n) => n + 1);
    };
    const resize = () => made?.resize();
    listen(setHeld);
    way.inside = way.moving = false;
    engineFor(view).then((e) => {
      if (!alive) return;
      made = e;
      e.canvas.addEventListener("webglcontextlost", lost);
      place.prepend(e.canvas);
      setEngine(e);
    }, fail);
    view.addEventListener("resize", resize);
    return () => {
      alive = false;
      view.removeEventListener("resize", resize);
      made?.canvas.removeEventListener("webglcontextlost", lost);
      release(setHeld, place, made?.canvas);
    };
  }, [round]);
  useEffect(() => {
    if (!engine || !apps.length) return;
    let alive = true;
    at.current = Math.min(at.current, apps.length - 1);
    setFront(false);
    engine
      .exhibit(
        apps.map((a) => a.own!.exhibit!),
        at.current,
      )
      .catch((e) => {
        console.error("[heimspiel] Vitrine", e);
        if (alive) onFail();
      });
    setShown(true);
    return () => void (alive = false);
  }, [engine, ids]);
  useEffect(() => {
    if (bar.held) return;
    const timers = [0, 40, 160].map((ms) => window.setTimeout(() => nav.current?.TakeFocus?.(), ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);
  useContent(() => nav.current?.TakeFocus?.());

  const enter = async () => {
    const app = apps[at.current];
    if (!app || leaving.current) return;
    leaving.current = true;
    engine?.approach(true);
    await Promise.all([pause(DRIVE_MS), Promise.race([app.own!.load?.().catch(() => undefined), pause(LIST_MS)])]);
    way.inside = way.moving = true;
    play(app);
    // Sind wir dann noch hier, ging etwas schief.
    await pause(3000);
    way.moving = leaving.current = false;
    if (!host.current) return;
    setFront(false);
    engine?.approach(false);
  };
  const present = (on: boolean) => {
    if (leaving.current) return;
    setFront(on);
    engine?.present(on);
  };
  const go = (i: number | undefined) => {
    if (leaving.current) return;
    if (i === undefined || !apps[i]) return;
    at.current = i;
    setFront(false);
    onPick(apps[i].appid);
    engine?.choose(i);
  };
  const onDirection = (e: GamepadEvent) => {
    const button = e.detail?.button;
    if (button === GamepadButton.DIR_LEFT) go(at.current - 1);
    else if (button === GamepadButton.DIR_RIGHT) go(at.current + 1);
    else if (button === GamepadButton.DIR_UP || button === GamepadButton.DIR_DOWN) {
      const next = engine?.beside(at.current, button === GamepadButton.DIR_UP ? -1 : 1);
      if (next === undefined && button === GamepadButton.DIR_UP) return onUp(e);
      go(next);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const app = held && apps[held.id];
  return (
    <div className="hs-root">
      <style>{CSS}</style>
      <Focusable className="hs-content" flow-children="column" onButtonDown={onButtonDown}>
        <Focusable
          className="hs-regal"
          focusClassName={FOCUSED}
          noFocusRing
          onActivate={() => (front ? void enter() : present(true))}
          onOKActionDescription={front ? "Zu den Spielen" : "Ansehen"}
          onGamepadDirection={onDirection}
          onGamepadFocus={() => void (bar.held = false)}
          {...upward}
          {...(front ? { onCancelButton: () => present(false), onCancelActionDescription: "Zurückstellen" } : {})}
          onMenuButton={onLayout}
          onMenuActionDescription="Als Raster"
          {...({ navRef: nav } as any)}
        >
          <div ref={host} className={`hs-stage3d hs-vitrine ${shown ? "" : "hs-gone"}`} />
          {app && held && (
            <div className="hs-rcard hs-vcard" key={held.id} style={{ left: `calc(${held.right}px + 2vh)`, maxWidth: `calc(100vw - ${held.right}px - 6vh)` }}>
              <div className="hs-title">{app.display_name}</div>
              <div className="hs-meta">{statusText(app)}</div>
              {app.own?.recent && <div className="hs-meta">{app.own.recent}</div>}
              {app.own?.text && <div className="hs-text">{app.own.text}</div>}
            </div>
          )}
        </Focusable>
        {tabs}
      </Focusable>
    </div>
  );
}
