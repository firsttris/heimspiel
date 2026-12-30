import { Focusable, GamepadButton, GamepadEvent } from "@decky/ui";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { bar, onUp, upward, useContent } from "./Bar";
import { FOCUSED } from "./common";
import type { Jump } from "./Items";
import { mediaBase } from "./konsolen";
import type { Held, Item, Regal as Engine, Setup } from "./regal/types";
import { App, coverUrls, openDetails, statusText } from "./steam";

/** So lange bleibt das Regal nach dem Verlassen geladen; danach gehört der Speicher der Grafikkarte wieder dem Spiel. */
const KEEP_MS = 20_000;
const FADE_MS = 180;
const MAX_LINES = 11;

/** Was in einer Hülle steckt, mit einem Bild für die Rückwand. */
export interface Inside { backdrop: string[]; list: Inner[] }
/** Eine Hülle in der Hülle: eine Staffel. */
export interface Inner { item: Omit<Item, "id" | "group">; title: string; status: string; lines: string[]; open: () => void }

let engine: { view: Window; made: Promise<Engine>; ended: number } | undefined;
let report: (held?: Held) => void = () => undefined;
function engineFor(view: Setup["view"]): Promise<Engine> {
  window.clearTimeout(engine?.ended);
  if (engine && engine.view !== view) stopRegal();
  engine ??= {
    view,
    ended: 0,
    made: (async () => {
      const base = `${await mediaBase()}/regal`;
      const { createRegal } = (await import(`${base}/regal.js`)) as { createRegal: (s: Setup) => Promise<Engine> };
      return createRegal({ view, base, onHeld: (h) => report(h) });
    })(),
  };
  return engine.made;
}
export function stopRegal() {
  const old = engine;
  engine = undefined;
  window.clearTimeout(old?.ended);
  old?.made.then((e) => e.dispose(), () => undefined);
}
const rest = () => void (engine && (engine.ended = window.setTimeout(stopRegal, KEEP_MS)));

/** Wo man zuletzt in eine Serie hineingesehen hat; bleibt erhalten, wenn man von ihrer Seite zurückkommt. */
const place: { appid?: number; at: number } = { at: 0 };

interface Props {
  apps: App[];
  start?: number;
  jump?: Jump;
  groupOf: (a: App) => string;
  onPick: (appid: number) => void;
  onSort?: () => void;
  sortLabel?: string;
  onLayout?: () => void;
  layoutLabel?: string;
  /** Das Regal ließ sich nicht aufbauen. */
  onFail: () => void;
  passive?: boolean;
  home?: boolean;
}

interface Card { title: string; status: string; text?: string; lines?: string[] }

/** Ein Schrank voller Hüllen. Er hat als Ganzes den Fokus; welche Hülle gewählt ist, weiß nur er. */
export function Regal({ apps, start, jump, groupOf, onPick, onSort, sortLabel, onLayout, layoutLabel, onFail, passive, home }: Props) {
  const nav = useRef<any>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [regal, setRegal] = useState<Engine>();
  const [inner, setInner] = useState<Inside & { appid: number }>();
  const [hidden, setHidden] = useState(true);
  const [held, setHeld] = useState<Held>();
  const [text, setText] = useState<{ appid: number; text: string }>();
  /** Immer aktuell, auch wenn Tastendrücke schneller kommen, als gezeichnet wird. */
  const at = useRef(Math.max(0, apps.findIndex((a) => a.appid === start)));
  const now = useRef({ apps, inner });
  now.current = { apps, inner };

  useLayoutEffect(() => {
    const host = stage.current;
    const view = host?.ownerDocument.defaultView as Setup["view"] | null;
    if (!host || !view) return;
    let made: Engine | undefined;
    let alive = true;
    report = setHeld;
    engineFor(view).then(
      (e) => {
        if (!alive) return;
        made = e;
        host.prepend(e.canvas);
        setRegal(e);
      },
      (e) => {
        console.error("[heimspiel] Regal", e);
        stopRegal();
        if (alive) onFail();
      },
    );
    const resize = () => made?.resize();
    view.addEventListener("resize", resize);
    return () => {
      alive = false;
      report = () => undefined;
      view.removeEventListener("resize", resize);
      made?.canvas.remove();
      rest();
    };
  }, []);

  // Zurück von der Seite einer Serie: wieder dort hineinsehen, wo man war.
  useEffect(() => {
    const app = apps[at.current];
    if (place.appid !== undefined && app?.appid === place.appid) void look(app, place.at);
    else place.appid = undefined;
  }, []);

  const ids = apps.map((a) => a.appid).join();
  const shownFor = useRef("");
  useEffect(() => {
    if (!regal || !apps.length) return;
    const key = inner ? `innen ${inner.appid}` : ids;
    if (key === shownFor.current) return;
    const first = !shownFor.current;
    shownFor.current = key;
    const show = () => {
      if (inner) regal.show(inner.list.map((x, id) => ({ ...x.item, id, group: "" })), place.at, { stage: { backdrop: inner.backdrop } });
      else regal.show(apps.map(itemOf), at.current);
      setHidden(false);
    };
    setHidden(true);
    setHeld(undefined);
    const timer = window.setTimeout(show, first ? 0 : FADE_MS);
    return () => window.clearTimeout(timer);
  }, [regal, ids, inner]);
  const itemOf = (a: App, id: number): Item => {
    const covers = coverUrls(a);
    return { small: covers, large: covers, ...a.own!.shelf!(), name: a.display_name, id, group: groupOf(a) };
  };

  const go = (i: number, down = false) => {
    const { apps, inner } = now.current;
    const next = Math.max(0, Math.min((inner?.list ?? apps).length - 1, i));
    if (inner) place.at = next;
    else {
      at.current = next;
      if (apps[next]) onPick(apps[next].appid);
    }
    regal?.choose(next, down);
  };
  // Neue Reihenfolge: Die Auswahl zieht mit.
  const lastIds = useRef(ids);
  if (lastIds.current !== ids) {
    lastIds.current = ids;
    at.current = Math.max(0, apps.findIndex((a) => a.appid === start));
  }
  useEffect(() => {
    if (!jump) return;
    const i = apps.findIndex((a) => a.appid === jump.appid);
    if (inner) leave();
    if (i >= 0) {
      at.current = i;
      if (!inner) regal?.choose(i);
    }
  }, [jump?.n]);

  useEffect(() => {
    if (passive || (home && bar.held)) return;
    const timers = [0, 40, 160].map((ms) => window.setTimeout(() => nav.current?.TakeFocus?.(), ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);
  useContent(() => nav.current?.TakeFocus?.());

  const look = async (app: App, from = 0) => {
    const inside = await app.own?.inside?.().catch(() => undefined);
    if (!inside || inside.list.length < 2) {
      place.appid = undefined;
      return openDetails(app);
    }
    place.appid = app.appid;
    place.at = Math.min(from, inside.list.length - 1);
    setInner({ appid: app.appid, ...inside });
  };
  const leave = () => {
    place.appid = undefined;
    setInner(undefined);
  };
  const activate = () => {
    const app = apps[at.current];
    if (inner) inner.list[place.at].open();
    else if (app?.own?.inside) void look(app);
    else if (app) openDetails(app);
  };

  const onDirection = (e: GamepadEvent) => {
    const button = e.detail?.button;
    const { inner } = now.current;
    if (button === GamepadButton.DIR_LEFT) go((inner ? place.at : at.current) - 1, true);
    else if (button === GamepadButton.DIR_RIGHT) go((inner ? place.at : at.current) + 1, true);
    else if (button === GamepadButton.DIR_UP || button === GamepadButton.DIR_DOWN) {
      const next = inner ? undefined : regal?.beside(at.current, button === GamepadButton.DIR_UP ? -1 : 1);
      if (next !== undefined) go(next, true);
      else if (button === GamepadButton.DIR_UP && !inner && home) return onUp(e);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  // Die Beschreibung einer Karte steht oft nicht in der Liste und kommt nach.
  const app = held && !inner ? apps[held.id] : undefined;
  useEffect(() => {
    if (!app || app.own?.text || !app.own?.info) return;
    let alive = true;
    app.own.info().then((i) => alive && setText({ appid: app.appid, text: i.text }), () => undefined);
    return () => void (alive = false);
  }, [app?.appid]);
  const season = held && inner?.list[held.id];
  const card: Card | undefined = season ? season : app && { title: app.display_name, status: statusText(app), text: app.own?.text ?? (text?.appid === app.appid ? text.text : undefined) };
  const width = stage.current?.clientWidth ?? 0;
  const right = held && held.right < width * 0.62;

  return (
    <Focusable
      className={`hs-regal ${inner ? "hs-inside" : ""}`}
      focusClassName={FOCUSED}
      noFocusRing
      onActivate={activate}
      onOKActionDescription={inner ? "Staffel öffnen" : "Ansehen"}
      onSecondaryButton={inner ? undefined : () => apps[at.current]?.own?.inside && openDetails(apps[at.current])}
      onSecondaryActionDescription={!inner && apps[at.current]?.own?.inside ? "Direkt zur Serie" : undefined}
      onOptionsButton={inner ? undefined : onSort}
      onOptionsActionDescription={inner ? undefined : onSort && (sortLabel ?? "Sortieren")}
      onMenuButton={onLayout}
      onMenuActionDescription={layoutLabel}
      onGamepadDirection={onDirection}
      onButtonUp={(e: GamepadEvent) => [GamepadButton.DIR_UP, GamepadButton.DIR_DOWN, GamepadButton.DIR_LEFT, GamepadButton.DIR_RIGHT].includes(e.detail?.button) && regal?.release()}
      onGamepadFocus={() => void (bar.held = false)}
      {...(home ? upward : {})}
      {...(inner ? { onCancelButton: leave, onCancelActionDescription: "Zurück ins Regal" } : {})}
      {...({ navRef: nav } as any)}
    >
      <div ref={stage} className={`hs-stage3d ${hidden ? "hs-gone" : ""}`} />
      {!regal && <div className="hs-empty hs-pulse">Das Regal wird aufgebaut …</div>}
      {card && held && (
        <div className={`hs-rcard ${inner ? "hs-fixed" : ""}`} key={inner ? `innen-${inner.appid}` : held.id} style={inner ? undefined : right ? { left: `calc(${held.right}px + 2.5vh)` } : { right: `calc(${width - held.left}px + 2.5vh)` }}>
          <div className="hs-title">{card.title}</div>
          <div className="hs-meta">{card.status}</div>
          {card.text && <div className="hs-text">{card.text}</div>}
          {card.lines && (
            <div className="hs-rlines">
              {card.lines.slice(0, MAX_LINES).map((l, i) => <div key={i}>{l}</div>)}
              {card.lines.length > MAX_LINES && <div>… und {card.lines.length - MAX_LINES} weitere</div>}
            </div>
          )}
        </div>
      )}
    </Focusable>
  );
}
