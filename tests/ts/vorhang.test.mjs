import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { Router } from "./umgebung.mjs";

const { launched } = await import("../../src/steam.ts");
const { watchStarts } = await import("../../src/vorhang.ts");
const APP = { appid: 7, gameid: "7", app_type: 1073741824, display_name: "Konsolenspiel" };
let zeigt, steam, ort;

beforeEach((t) => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"] });
  zeigt = [];
  steam = { vorn: true, laeuft: [] };
  ort = { pathname: "/library/home" };
  Router.WindowStore = { GamepadUIMainWindowInstance: { m_history: { location: ort } } };
  globalThis.SteamUIStore = {
    BIsAnyWindowFocused: () => steam.vorn,
    get RunningApps() {
      return steam.laeuft;
    },
  };
  globalThis.SteamClient = { Apps: new Proxy({}, { get: () => () => ({ unregister() {} }) }) };
});
// In kleinen Schritten: Die nachgestellte Uhr zeigt in jedem Aufruf schon das Ende des Schritts.
const warte = (t, ms) => Array.from({ length: ms / 100 }, () => t.mock.timers.tick(100));

test("auf dem Desktop steht das Ladebild, bis das Fenster da ist", (t) => {
  t.after(watchStarts((an) => zeigt.push(an)));
  launched.tell(APP);
  warte(t, 1000);
  steam.laeuft = [APP];
  warte(t, 3000);
  assert.deepEqual(zeigt, [true]);
  steam.vorn = false;
  warte(t, 1200);
  assert.deepEqual(zeigt, [true, false]);
});

test("im Game Mode übernimmt Steams eigene Seite", (t) => {
  t.after(watchStarts((an) => zeigt.push(an)));
  launched.tell(APP);
  ort.pathname = "/apprunning";
  warte(t, 5000);
  assert.deepEqual(zeigt, [false]);
});

test("bleibt nicht stehen: nach dem Ende, ohne Start und ohne neues Fenster", (t) => {
  for (const ablauf of [() => ((steam.laeuft = [APP]), warte(t, 400), (steam.laeuft = []), warte(t, 400)), () => warte(t, 31_000), () => ((steam.laeuft = [APP]), warte(t, 13_000))]) {
    zeigt = [];
    steam.laeuft = [];
    const ende = watchStarts((an) => zeigt.push(an));
    launched.tell(APP);
    warte(t, 600);
    ablauf();
    assert.deepEqual(zeigt, [true, false]);
    ende();
  }
});

test("was schon läuft, kommt ohne Ladebild nach vorn", (t) => {
  steam.laeuft = [APP];
  t.after(watchStarts((an) => zeigt.push(an)));
  launched.tell(APP);
  warte(t, 2000);
  assert.deepEqual(zeigt, []);
});
