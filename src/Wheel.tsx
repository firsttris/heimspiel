import { Focusable, GamepadButton, GamepadEvent } from "@decky/ui";
import { CSSProperties, ReactNode, useEffect, useRef, useState } from "react";

import { onUp, upward, useContent } from "./Bar";
import { Art } from "./common";
import { App, coverUrls, play, statusText } from "./steam";
import { CSS } from "./styles";

/** So viele Nachbarn stehen links und rechts; der jeweils letzte ist unsichtbar und gleitet nur herein. */
const SIDE = 4;
const SETTLE_MS = 500;
const NEXT_SCENE_MS = 7000;

/** Spielbilder der gewählten Konsole, langsam wechselnd im Hintergrund. */
function Scenes({ app }: { app: App }) {
  const [urls, setUrls] = useState<string[]>([]);
  const [i, setI] = useState(0);
  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(
      () =>
        app.own?.scenes?.().then(
          (x) => alive && setUrls(x),
          (e) => console.error("[heimspiel]", e),
        ),
      SETTLE_MS,
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, []);
  useEffect(() => {
    if (urls.length < 2) return;
    const timer = window.setInterval(() => setI((n) => (n + 1) % urls.length), NEXT_SCENE_MS);
    return () => window.clearInterval(timer);
  }, [urls]);
  // Das vorige bleibt darunter stehen, bis das neue ganz da ist.
  const last = (i + urls.length - 1) % (urls.length || 1);
  return (
    <>
      {(urls.length > 1 ? [last, i] : urls.length ? [0] : []).map((n) => (
        <Scene key={urls[n]} url={urls[n]} />
      ))}
    </>
  );
}
function Scene({ url }: { url: string }) {
  const [ready, setReady] = useState(false);
  return <img className={`hs-scene ${ready ? "hs-ready" : ""}`} src={url} decoding="async" draggable={false} onLoad={() => setReady(true)} />;
}

interface Props {
  apps: App[];
  start?: number;
  onPick: (appid: number) => void;
  onLayout: () => void;
  onButtonDown: (e: GamepadEvent) => void;
  tabs: ReactNode;
  loading: boolean;
}

/** Die Konsolen als Karussell. Nur die Mitte hat den Fokus; Links und Rechts drehen weiter. */
export function Wheel({ apps, start, onPick, onLayout, onButtonDown, tabs, loading }: Props) {
  const [picked, setPicked] = useState(start);
  const nav = useRef<any>(null);
  const at = Math.max(
    0,
    apps.findIndex((a) => a.appid === picked),
  );
  const app = apps[at];
  const ready = !!app;
  useEffect(() => {
    if (!ready) return;
    const timers = [0, 40, 160].map((ms) => window.setTimeout(() => nav.current?.TakeFocus?.(), ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [ready]);

  useContent(() => nav.current?.TakeFocus?.());

  /** Sofort aktuell, auch wenn Tastendrücke schneller kommen, als gezeichnet wird. */
  const now = useRef(app?.appid);
  now.current = app?.appid;
  const turn = (by: number) => {
    if (!apps.length) return;
    const from = Math.max(
      0,
      apps.findIndex((a) => a.appid === now.current),
    );
    const next = apps[(from + by + apps.length) % apps.length].appid;
    now.current = next;
    setPicked(next);
    onPick(next);
  };
  const onDirection = (e: GamepadEvent) => {
    const button = e.detail?.button;
    if (button === GamepadButton.DIR_UP) return onUp(e);
    if (button !== GamepadButton.DIR_LEFT && button !== GamepadButton.DIR_RIGHT) return;
    e.preventDefault();
    e.stopPropagation();
    turn(button === GamepadButton.DIR_LEFT ? -1 : 1);
  };

  const buttonDown = (e: GamepadEvent) => {
    const button = e.detail?.button;
    if (button === GamepadButton.TRIGGER_LEFT) turn(-1);
    else if (button === GamepadButton.TRIGGER_RIGHT) turn(1);
    else onButtonDown(e);
  };

  // Bei wenigen Einträgen darf keiner doppelt erscheinen.
  const side = Math.min(SIDE, Math.floor((apps.length - 1) / 2));
  const places = Array.from({ length: 2 * side + 1 }, (_, i) => i - side);
  return (
    <div className="hs-root hs-wheel" style={{ "--hs-tile": app?.own?.color ?? "#33303a" } as CSSProperties}>
      <style>{CSS}</style>
      <div className="hs-back">
        {app && <Scenes key={app.appid} app={app} />}
        <div className="hs-wash" />
      </div>
      <Focusable className="hs-content" flow-children="column" onButtonDown={buttonDown}>
        {tabs}
        {!app && <div className={`hs-empty ${loading ? "hs-pulse" : ""}`}>{loading ? "Konsolen werden gelesen …" : "Hier ist noch nichts."}</div>}
        {app && (
          <Focusable
            className="hs-stage"
            noFocusRing
            onActivate={() => play(app)}
            onOKActionDescription="Öffnen"
            onGamepadDirection={onDirection}
            {...upward}
            onMenuButton={onLayout}
            onMenuActionDescription="Als Vitrine"
            {...({ navRef: nav } as any)}
          >
            {places.map((d) => {
              const a = apps[(at + d + apps.length) % apps.length];
              const far = Math.abs(d);
              const style = { "--hs-d": d, "--hs-size": d ? 0.62 - 0.06 * (far - 1) : 1, opacity: d ? (far === side && side === SIDE ? 0 : 0.62 - 0.16 * (far - 1)) : 1, zIndex: SIDE - far } as CSSProperties;
              return (
                <div key={a.appid} className={`hs-stop ${d ? "" : "hs-mid"}`} style={style} onClick={d ? (e) => (e.stopPropagation(), turn(d)) : undefined}>
                  <Art urls={coverUrls(a)} fallback={<div className="hs-title">{a.display_name}</div>} />
                </div>
              );
            })}
          </Focusable>
        )}
        {app && (
          <div className="hs-caption" key={app.appid}>
            <div className="hs-title">{app.display_name}</div>
            <div className="hs-meta">{statusText(app)}</div>
            {app.own?.text && <div className="hs-text">{app.own.text}</div>}
          </div>
        )}
        <div className="hs-dots">
          <span className="hs-key">L2</span>
          {apps.map((a, i) => (
            <i key={a.appid} className={i === at ? "hs-on" : ""} />
          ))}
          <span className="hs-key">R2</span>
        </div>
      </Focusable>
    </div>
  );
}
