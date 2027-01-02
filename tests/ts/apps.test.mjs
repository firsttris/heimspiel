import assert from "node:assert/strict";
import { after, test } from "node:test";

import { dienst } from "./umgebung.mjs";

const SHORTCUT = 1073741824;
const uhr = globalThis.setTimeout;
// Die Wartezeiten des Plugins laufen hier tausendmal schneller.
globalThis.setTimeout = (f, ms, ...rest) => uhr(f, ms / 1000, ...rest);

test("Einträge anderer Geräte ersetzen den eigenen nicht, auch wenn das Gerät inzwischen aus ist", async () => {
  const angelegt = [];
  dienst.apps = () => ["YouTube", "Netflix", "Prime Video"].map((name) => ({ name, exe: "/usr/bin/python3", options: name }));
  globalThis.controllerConfiguratorStore = { m_controllerList: [] };
  globalThis.SteamUIStore = { RunningApps: [] };
  globalThis.appStore = {
    allApps: [
      { appid: 1, app_type: SHORTCUT, display_name: "YouTube", per_client_data: [{ clientid: "859126" }] },
      { appid: 2, app_type: SHORTCUT, display_name: "Netflix", per_client_data: [{ clientid: "0", display_status: 11, is_available_on_current_platform: true }] },
      // Von einem Gerät, das inzwischen aus ist
      { appid: 4, app_type: SHORTCUT, display_name: "Prime Video", per_client_data: [{ clientid: "0", display_status: 14 }] },
    ],
  };
  globalThis.SteamClient = {
    Apps: { AddShortcut: async (name) => (angelegt.push(name), 3), SetShortcutExe() {}, SetShortcutName() {}, SetShortcutLaunchOptions() {}, SetAppResolutionOverride() {} },
  };
  const { startApps, stopApps } = await import("../../src/apps.ts");
  after(stopApps);
  startApps();
  await new Promise((r) => uhr(r, 60));
  assert.deepEqual(angelegt, ["YouTube", "Prime Video"]);
});
