import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

import "./umgebung.mjs";

const { NAMEN } = await import("../../src/anstrich-namen.ts");
const { fits, sheetOf } = await import("../../src/anstrich-stil.ts");

test("jede eigene Klasse im Stil hat einen Steam-Namen, und jeder Name wird gebraucht", () => {
  const css = sheetOf(NAMEN);
  const ordner = new URL("../../src/", import.meta.url);
  const code = readdirSync(ordner)
    .filter((datei) => datei.endsWith(".tsx"))
    .map((datei) => readFileSync(new URL(datei, ordner), "utf8"))
    .join("");
  for (const [name, steam] of Object.entries(NAMEN)) assert.ok(css.includes(`.${steam}`) || new RegExp(`NAMEN\\.${name}\\b`).test(code), `${name} wird nicht gebraucht`);
  // Was übrig bleibt, sind Steams lesbare Klassen; neue hier eintragen.
  const left = new Set([...css.matchAll(/\.([A-Z][A-Za-z]+)(?![\w-])/g)].map((m) => m[1]));
  assert.deepEqual([...left].sort(), ["ContextMenuPopupBody", "DialogButton", "DialogCheckbox", "DialogContent", "DialogContentTransition", "DialogDropDown", "DialogInput", "ModalDialogBody", "PageListColumn", "Primary", "Secondary"]);
  assert.equal(css.split("{").length, css.split("}").length);
});

test("nach einem Umbau von Steam bleibt das Fenster lieber ganz, wie es war", () => {
  const all = Object.values(NAMEN);
  assert.ok(fits(new Set(all)));
  assert.ok(fits(new Set(all.slice(3))));
  assert.ok(!fits(new Set(all.slice(all.length / 2))));
  assert.ok(!fits(new Set()));
});
