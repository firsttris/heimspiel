import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { Router, meldungen } from "./umgebung.mjs";

const SHORTCUT = 1073741824;
let gestartet;
beforeEach(() => {
  gestartet = [];
  meldungen.length = 0;
  Router.MainRunningApp = undefined;
  const eintrag = { appid: 7, display_name: "Konsolenspiel", app_type: SHORTCUT, installed: true };
  globalThis.appStore = { allApps: [eintrag], GetAppOverviewByAppID: () => eintrag };
  globalThis.SteamClient = {
    Apps: { SetShortcutLaunchOptions() {}, SetCustomArtworkForApp: async () => {}, ClearCustomArtworkForApp: async () => {}, SetAppResolutionOverride() {}, RunGame: (id) => gestartet.push(id) },
  };
});
const { startJob, started } = await import("../../src/start.ts");
const gleich =
  (ms, job = { script: "starten.py" }) =>
  () =>
    new Promise((fertig) => setTimeout(() => fertig(job), ms));

test("zweimal A startet nur einmal", async () => {
  await Promise.all([startJob("stremio", "film:1", "Film", gleich(20)), startJob("stremio", "film:1", "Film", gleich(20))]);
  assert.equal(gestartet.length, 1);
});

test("solange etwas startet, drängt sich nichts anderes dazwischen", async () => {
  const [erster, zweiter] = await Promise.all([startJob("stremio", "film:1", "Erster", gleich(40)), startJob("mediathek", "film:2", "Zweiter", gleich(5))]);
  assert.deepEqual([erster, zweiter, started.key], [true, false, "film:1"]);
  assert.equal(gestartet.length, 1);
});

test("nach einem Fehlschlag geht der nächste Versuch", async () => {
  assert.equal(await startJob("film", "film:1", "Film", gleich(1, { error: "Der Server antwortet nicht." })), false);
  assert.equal(await startJob("film", "film:1", "Film", gleich(1)), true);
  assert.equal(gestartet.length, 1);
});

test("der gleichnamige Eintrag eines anderen Geräts zählt nicht, hier entsteht ein eigener", async () => {
  const fremd = { appid: 9, display_name: "Konsolenspiel", app_type: SHORTCUT, per_client_data: [{ clientid: "859126", client_name: "box" }] };
  const eigen = { appid: 11, display_name: "Konsolenspiel", app_type: SHORTCUT, installed: true, per_client_data: [{ clientid: "0" }] };
  globalThis.appStore = { allApps: [fremd], GetAppOverviewByAppID: (id) => (id === 11 ? eigen : fremd) };
  Object.assign(globalThis.SteamClient.Apps, { AddShortcut: async () => 11, SetShortcutName() {} });
  assert.equal(await startJob("tv", "tv:1", "Sender", gleich(1)), true);
  assert.deepEqual(gestartet.map(String), ["11"]);
});
