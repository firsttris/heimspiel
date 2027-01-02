import assert from "node:assert/strict";
import { test } from "node:test";

import { dienst } from "./umgebung.mjs";

const eintrag = (appid, display_name, icon_data) => ({ appid, display_name, icon_data, app_type: 1073741824 });
const gesetzt = {};
const gewaehlt = { 3: ["/customimages/3_hero.png"] };
const bilder = [];
globalThis.appStore = {
  GetCustomVerticalCapsuleURLs: () => [],
  GetCustomHeroImageURLs: (app) => gewaehlt[app.appid] ?? [],
  GetCustomLandcapeImageURLs: () => [],
  allApps: [eintrag(1, "YouTube"), eintrag(2, "Mein Spiel"), eintrag(3, "Selbst gewählt", "abc"), eintrag(4, "Fremdes Programm"), eintrag(5, "Ohne Bild"), eintrag(6, "Konsolenspiel")],
};
globalThis.SteamClient = { Apps: { SetShortcutIcon: (id, path) => (gesetzt[id] = path), SetCustomArtworkForApp: async (id, _data, _type, kind) => bilder.push([id, kind]) } };
globalThis.Image = class {
  naturalWidth = 600;
  naturalHeight = 900;
  async decode() {}
};
globalThis.document = { createElement: () => ({ getContext: () => ({ drawImage() {} }), toDataURL: () => "data:image/png;base64,AAAA" }) };
Object.assign(dienst, { icon_source: (id) => (id === "ohne" ? null : { data: "", type: "image/jpeg" }), save_icon: (name) => `/symbole/${name}.png` });

const { giveCovers, giveIcons } = await import("../../src/symbole.ts");

test("nur eigene Einträge ohne Symbol bekommen eines", async () => {
  const cover = null;
  await giveIcons(
    new Map([
      [2, { id: "spiel", cover }],
      [3, { id: "gewaehlt", cover }],
      [5, { id: "ohne", cover }],
    ]),
  );
  assert.deepEqual(gesetzt, { 1: "/symbole/youtube.png", 2: "/symbole/spiel.png", 6: "/symbole/konsolenspiel.png" });
});

test("Streaming-Seiten bekommen Cover, selbst gewählte Bilder bleiben", async () => {
  appStore.allApps[2].display_name = "Netflix";
  await giveCovers();
  assert.deepEqual(bilder, [
    [1, 0],
    [1, 1],
    [1, 3],
    [3, 0],
    [3, 3],
  ]);
});
