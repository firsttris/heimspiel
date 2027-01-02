// Im Game Mode legt Steam beim Start seine Seite /apprunning über alles. In Big Picture auf dem Desktop gibt es die nicht:
// Dort legen wir das Ladebild selbst darüber, bis das Fenster des Gestarteten da ist.
import { Router } from "@decky/ui";

import { type App, launched, onLaunch } from "./steam";

declare const SteamUIStore: any;

const TICK_MS = 200;
/** So lange hat Steam Zeit, selbst ein Ladebild zu öffnen. */
const STEAM_MS = 400;
/** Ein neues Fenster ist erst einen Moment nach dem Fokus wirklich gezeichnet. */
const DRAWN_MS = 800;
/** Ohne Zeichen vom Gestarteten, und wenn es läuft, sein Fenster aber nie nach vorn kommt. */
const START_MS = 30_000;
const WINDOW_MS = 12_000;

const pathname = (): string => (Router.WindowStore?.GamepadUIMainWindowInstance as any)?.m_history?.location?.pathname ?? "";
const focused = (): boolean => !!SteamUIStore.BIsAnyWindowFocused?.();
const runs = (a: App): boolean => SteamUIStore.RunningApps.some((r: any) => r.appid === a.appid);

function cover(a: App, show: (on: boolean) => void): () => void {
  const began = Date.now();
  const inFront = focused();
  const at: { shown?: boolean; ran?: number; left?: number } = {};
  const step = () => {
    const now = Date.now();
    if (pathname().startsWith("/apprunning")) return done();
    if (now - began < STEAM_MS) return;
    if (!at.shown) show((at.shown = true));
    if (!runs(a)) return at.ran || now - began > START_MS ? done() : undefined;
    at.ran ??= now;
    at.left = inFront && !focused() ? (at.left ?? now) : undefined;
    if (now - (at.left ?? now) >= DRAWN_MS || now - at.ran > WINDOW_MS) done();
  };
  const timer = window.setInterval(step, TICK_MS);
  // Will Steam etwas wissen, darf nichts davor stehen.
  const unwatch = onLaunch(a, { start: () => undefined, end: () => undefined, ask: () => done() });
  const done = () => {
    window.clearInterval(timer);
    unwatch();
    show(false);
  };
  return done;
}

/** Meldet, wann das Ladebild zu sehen sein soll. Zurück kommt das Ende davon. */
export function watchStarts(show: (on: boolean) => void): () => void {
  const open: { close?: () => void } = {};
  launched.tell = (a) => {
    open.close?.();
    // Was schon läuft, kommt nur nach vorn.
    open.close = runs(a) ? undefined : cover(a, show);
  };
  return () => {
    launched.tell = undefined;
    open.close?.();
  };
}
