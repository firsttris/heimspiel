import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";

import { dienst } from "./umgebung.mjs";

const SHORTCUT = 1073741824;
const ID = "11111111-2222-3333-4444-555555555555";
const warten = (ms) => new Promise((r) => globalThis.echteUhr(r, ms));
let angelegt, antwortet;
// Die Wartezeiten des Plugins laufen hier hundertmal schneller.
globalThis.echteUhr = globalThis.setTimeout;
globalThis.setTimeout = (f, ms, ...rest) => globalThis.echteUhr(f, ms / 100, ...rest);

beforeEach(() => {
  angelegt = [];
  antwortet = false;
  Object.assign(dienst, {
    available: () => true,
    launcher: () => "/opt/laufzeit",
    get_created: () => [],
    set_created() {},
    install_status: () => null,
    artwork: () => ({}),
    library_cached: () => [],
    library: () => [{ key: "local:1", name: "Mein Spiel", source: "local", gameId: ID, steamId: 1, cover: null, wide: null, network: true }],
  });
  globalThis.appStore = { allApps: [{ appid: 7, app_type: SHORTCUT, display_name: "Mein Spiel" }], GetAppOverviewByAppID: (id) => appStore.allApps.find((a) => a.appid === id) };
  globalThis.SteamClient = {
    Apps: {
      RegisterForAppDetails: (_id, melde) => {
        if (antwortet) globalThis.echteUhr(() => melde({ strShortcutLaunchOptions: `--run ${ID}` }), 1);
        return { unregister() {} };
      },
      AddShortcut: async (name) => (angelegt.push(name), 100 + angelegt.length),
      SetShortcutName() {},
      SetShortcutLaunchOptions() {},
      SetCustomArtworkForApp: async () => {},
      RemoveShortcut() {},
    },
  };
});

const { refresh, startLaufzeit, stopLaufzeit } = await import("../../src/laufzeit.ts");
after(stopLaufzeit);

test("antwortet Steam nach dem Hochfahren zu langsam, steht kein Spiel doppelt in der Bibliothek", async () => {
  startLaufzeit();
  await refresh();
  assert.deepEqual(angelegt, []);
  antwortet = true;
  await refresh();
  await warten(20);
  assert.deepEqual(angelegt, []);
  // Ein neues Spiel kommt weiterhin dazu.
  const eins = dienst.library()[0];
  dienst.library = () => [eins, { ...eins, key: "local:2", name: "Neues Spiel", gameId: ID.replace("1", "2") }];
  await refresh();
  assert.deepEqual(angelegt, ["Neues Spiel"]);
});
