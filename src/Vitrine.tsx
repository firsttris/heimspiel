import { Focusable, GamepadButton, GamepadEvent } from "@decky/ui";
import { ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { bar, onUp, upward, useContent } from "./Bar";
import { FOCUSED } from "./common";
import { engineFor, isStopped, listen, rest, stopRegal } from "./Regal";
import { MAKERS } from "./konsolen";
import type { Held, Regal as Engine, Setup } from "./regal/types";
import { App, play, statusText } from "./steam";
import { CSS } from "./styles";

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
  const [shown, setShown] = useState(false);
  const [held, setHeld] = useState<Held>();
  const at = useRef(Math.max(0, apps.findIndex((a) => a.appid === start)));
  const ids = apps.map((a) => a.appid).join();

  useLayoutEffect(() => {
    const view = host.current?.ownerDocument.defaultView as Setup["view"] | null;
    if (!view) return;
    let made: Engine | undefined;
    let alive = true;
    const fail = (e: unknown) => {
      console.error("[heimspiel] Vitrine", e);
      stopRegal();
      if (alive) onFail();
    };
    // Beim Neuladen des Plugins räumt es selbst auf; das ist kein Fehler.
    const lost = () => void (isStopped() || fail("Grafik verloren"));
    const resize = () => made?.resize();
    listen(setHeld);
    engineFor(view).then((e) => {
      if (!alive) return;
      made = e;
      e.canvas.addEventListener("webglcontextlost", lost);
      host.current?.prepend(e.canvas);
      setEngine(e);
    }, fail);
    view.addEventListener("resize", resize);
    return () => {
      alive = false;
      listen();
      view.removeEventListener("resize", resize);
      made?.canvas.removeEventListener("webglcontextlost", lost);
      made?.canvas.remove();
      rest();
    };
  }, []);
  useEffect(() => {
    if (!engine || !apps.length) return;
    let alive = true;
    at.current = Math.min(at.current, apps.length - 1);
    engine.exhibit(apps.map((a) => a.own!.exhibit!), at.current).then(
      () => alive && setShown(true),
      (e) => {
        console.error("[heimspiel] Vitrine", e);
        if (alive) onFail();
      },
    );
    return () => void (alive = false);
  }, [engine, ids]);
  useEffect(() => {
    if (bar.held) return;
    const timers = [0, 40, 160].map((ms) => window.setTimeout(() => nav.current?.TakeFocus?.(), ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);
  useContent(() => nav.current?.TakeFocus?.());

  const go = (i: number | undefined) => {
    if (i === undefined || !apps[i]) return;
    at.current = i;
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
          onActivate={() => apps[at.current] && play(apps[at.current])}
          onOKActionDescription="Öffnen"
          onGamepadDirection={onDirection}
          onGamepadFocus={() => void (bar.held = false)}
          {...upward}
          onMenuButton={onLayout}
          onMenuActionDescription="Als Raster"
          {...({ navRef: nav } as any)}
        >
          <div ref={host} className={`hs-stage3d hs-vitrine ${shown ? "" : "hs-gone"}`} />
          {!shown && <div className="hs-empty hs-pulse">Die Vitrine wird aufgebaut …</div>}
          {app && held && (
            <div className="hs-rcard hs-vcard" key={held.id} style={{ left: `calc(${held.right}px + 2vh)`, maxWidth: `calc(100vw - ${held.right}px - 6vh)` }}>
              <div className="hs-title">{app.display_name}</div>
              <div className="hs-meta">{statusText(app)}</div>
              {app.own?.text && <div className="hs-text">{app.own.text}</div>}
            </div>
          )}
        </Focusable>
        {tabs}
      </Focusable>
    </div>
  );
}
