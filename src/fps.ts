// Steams eigene Anzeige der Bilder je Sekunde: in Spielen an, in Videos aus. Sie misst am Bild für den Fernseher und
// geht deshalb auch bei Konsolenspielen. Eine andere Stufe aus Steams Schnellmenü gilt ab dann für alle Spiele.
import { brandOf } from "./marken";
import { started } from "./start";
import { ROM_LAUNCHER, getApp } from "./steam";

declare const SteamClient: any;

const KEY = "heimspiel-fps";
/** Steams kleinste Stufe trägt die Nummer 4, aus ist 0. */
const SMALLEST = 4;
const STEAM = [0x81, 0x06];

/** Liest aus Steams Nachricht (Protobuf) das Feld, zu dem `path` führt. */
function field(bytes: Uint8Array, [want, ...path]: number[]): number | undefined {
  let i = 0;
  const number = () => {
    let [value, shift, byte] = [0, 1, 0];
    do {
      byte = bytes[i++];
      value += (byte & 127) * shift;
      shift *= 128;
    } while (byte > 127);
    return value;
  };
  while (i < bytes.length) {
    const tag = number();
    const kind = tag & 7;
    const value = kind === 0 || kind === 2 ? number() : 0;
    const from = i;
    i += kind === 2 ? value : kind === 5 ? 4 : kind === 1 ? 8 : 0;
    if (tag >> 3 === want) return path.length ? field(bytes.subarray(from, i), path) : value;
  }
  return undefined;
}

/** settings_delta.global.perf_overlay_level = level */
const set = (level: number) => SteamClient.System.Perf.UpdateSettings(btoa(String.fromCharCode(0x08, ...STEAM, 0x1a, 4, 0x0a, 2, 0x28, level)));

const isVideo = (name: string) => (name === ROM_LAUNCHER ? !!started.page && started.page !== "rom" : !!brandOf(name));

let stop: (() => void) | undefined;
export function startFps() {
  const perf = SteamClient.System?.Perf;
  if (stop || !perf?.RegisterForStateChanges) return;
  let level: number | undefined;
  let game = false;
  /** Was wir gerade verlangt haben; bis es da ist, sagt Steams Stand nichts über den Wunsch. */
  let asked: number | undefined;
  const want = (next: number) => {
    if (level === next) return;
    asked = next;
    set(next);
  };
  const state = perf.RegisterForStateChanges((data: ArrayBuffer) => {
    level = field(new Uint8Array(data), [2, 1, 5]) ?? level;
    if (asked !== undefined) {
      if (level === asked) asked = undefined;
    } else if (game && level !== undefined) localStorage.setItem(KEY, String(level));
  });
  const life = SteamClient.GameSessions.RegisterForAppLifetimeNotifications((n: { unAppID: number; bRunning: boolean }) => {
    const name = getApp(n.unAppID)?.display_name ?? "";
    game = n.bRunning && !isVideo(name);
    if (n.bRunning) want(game ? Number(localStorage.getItem(KEY) ?? SMALLEST) : 0);
  });
  stop = () => {
    state?.unregister?.();
    life?.unregister?.();
    stop = undefined;
  };
}
export const stopFps = () => stop?.();
