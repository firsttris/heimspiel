import { Focusable, GamepadButton, GamepadEvent } from "@decky/ui";
import { ReactNode, useLayoutEffect, useRef } from "react";

import { FOCUSED } from "./common";

/** So lange bleibt man auf einem Unterpunkt, bevor er sich öffnet; beim Durchlaufen lädt nichts. */
const FOLLOW_MS = 250;

type Nav = { current: any };
const slots: { tab?: Nav; sub?: Nav; content?: () => void } = {};

/** Solange der Fokus in der Leiste ist, holt ihn sich eine neue Liste nicht. */
export const bar = { held: false };

const focus = (nav?: Nav) => !!nav?.current && (nav.current.TakeFocus?.(), true);
/** Aus der Liste in die Leiste, zum nächstgelegenen gewählten Punkt. */
export const toBar = () => void (focus(slots.sub) || focus(slots.tab));
const toContent = () => {
  bar.held = false;
  slots.content?.();
};

/** Womit eine Ansicht sagt, wie sie den Fokus bekommt. */
export function useContent(take: () => void) {
  const now = useRef(take);
  now.current = take;
  useLayoutEffect(() => {
    const mine = () => now.current();
    slots.content = mine;
    return () => void (slots.content === mine && (slots.content = undefined));
  }, []);
}

/** Für alles unter der Leiste: B führt hinauf. */
export const upward = { onCancelButton: toBar, onCancelActionDescription: "Zur Leiste" };

const stop = (e: GamepadEvent) => {
  e.preventDefault();
  e.stopPropagation();
};
/** Hoch führt sicher in die Leiste, statt sich auf Steams Suche nach dem nächsten Nachbarn zu verlassen. */
export const onUp = (e: GamepadEvent) => {
  if (e.detail?.button !== GamepadButton.DIR_UP) return;
  stop(e);
  toBar();
};

interface ChipProps {
  kind: "tab" | "sub";
  on: boolean;
  label: string;
  onPick: () => void;
  onFocus?: () => void;
}
function Chip({ kind, on, label, onPick, onFocus }: ChipProps) {
  const nav = useRef<any>(null);
  useLayoutEffect(() => {
    if (!on) return;
    slots[kind] = nav;
    return () => void (slots[kind] === nav && (slots[kind] = undefined));
  }, [on]);
  return (
    <Focusable className={`hs-${kind} ${on ? "hs-on" : ""}`} focusClassName={FOCUSED} noFocusRing onActivate={on ? toContent : onPick} onGamepadFocus={onFocus} {...({ navRef: nav } as any)}>
      {label}
    </Focusable>
  );
}

interface Props<V, S> {
  views: { id: V; label: string }[];
  view: V;
  subs: readonly { id: S; label: string }[];
  sub: S;
  /** `follow`: nur vorgezeigt, der Fokus bleibt in der Leiste. */
  onShow: (view: V, sub?: S, follow?: boolean) => void;
  subsClass?: string;
  /** Steht rechts neben den Reitern. */
  children?: ReactNode;
}

/** Reiter und darunter höchstens eine Zeile Unterpunkte; die öffnen sich schon beim Drüberlaufen. */
export function Bar<V extends string, S extends string>({ views, view, subs, sub, onShow, subsClass = "", children }: Props<V, S>) {
  const timer = useRef(0);
  const rest = () => window.clearTimeout(timer.current);
  useLayoutEffect(() => rest, []);
  const root = useRef<HTMLDivElement>(null);
  // Wechselt mit dem Unterpunkt die ganze Ansicht, verliert Steam manchmal den Fokus; dann holt ihn die Leiste zurück.
  useLayoutEffect(() => {
    const view = root.current?.ownerDocument.defaultView;
    if (!bar.held || !view) return;
    const timers = [40, 160, 400].map((ms) => view.setTimeout(() => bar.held && !view.document.querySelector(".gpfocus") && toBar(), ms));
    return () => timers.forEach((t) => view.clearTimeout(t));
  }, []);
  const follow = (id: S) => {
    rest();
    bar.held = true;
    if (id !== sub) timer.current = window.setTimeout(() => onShow(view, id, true), FOLLOW_MS);
  };
  const onTabs = (e: GamepadEvent) => {
    if (e.detail?.button !== GamepadButton.DIR_DOWN) return;
    stop(e);
    if (!focus(slots.sub)) toContent();
  };
  const onSubs = (e: GamepadEvent) => {
    const button = e.detail?.button;
    if (button !== GamepadButton.DIR_DOWN && button !== GamepadButton.DIR_UP) return;
    stop(e);
    if (button === GamepadButton.DIR_UP) focus(slots.tab);
    else toContent();
  };
  return (
    <>
      {/* Weiter hinauf geht es nicht: Steams Zurück spränge von hier durch die zuletzt besuchten Seiten. */}
      <Focusable className="hs-tabs" flow-children="row" onGamepadDirection={onTabs} onCancelButton={() => undefined} ref={root}>
        <span className="hs-key">L1</span>
        {views.map((v) => (
          <Chip key={v.id} kind="tab" on={v.id === view} label={v.label} onPick={() => onShow(v.id)} />
        ))}
        <span className="hs-key">R1</span>
        {children}
      </Focusable>
      {subs.length > 0 && (
        <Focusable className={`hs-subs ${subsClass}`} flow-children="row" onGamepadDirection={onSubs} onCancelButton={() => void focus(slots.tab)} onCancelActionDescription="Zu den Reitern">
          {subs.map((x) => (
            <Chip key={x.id || "alle"} kind="sub" on={x.id === sub} label={x.label} onPick={() => (rest(), onShow(view, x.id))} onFocus={() => follow(x.id)} />
          ))}
        </Focusable>
      )}
    </>
  );
}
