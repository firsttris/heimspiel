import assert from "node:assert/strict";
import { test } from "node:test";

import "./umgebung.mjs";

const { changes } = await import("../../src/ladenstil.ts");

const regel = (selectorText, angaben) => {
  const style = Object.assign(Object.keys(angaben), { getPropertyValue: (n) => angaben[n].replace(" !important", ""), getPropertyPriority: (n) => (angaben[n].endsWith("!important") ? "important" : "") });
  return { selectorText, style };
};

test("nur geänderte Farben kommen in den Stil für den Shop", () => {
  const css = changes([
    regel(".flaeche", { "background-color": "rgb(27, 40, 56)", width: "10px" }),
    regel(".link", { color: "rgb(103, 193, 245) !important" }),
    regel(".kaufen", { background: "rgb(164, 208, 7)" }),
    regel(":root", { "--wichtig": "#1a9fff" }),
    { conditionText: "(min-width: 1px)", cssText: "@media (min-width: 1px) { .x { } }", cssRules: [regel(".x", { color: "rgb(26, 159, 255)" })] },
  ]);
  assert.equal(css, ".flaeche{background-color:rgb(38, 38, 40)}.link{color:rgb(180, 180, 182)!important}:root{--wichtig:rgb(255, 106, 31)}@media (min-width: 1px) {.x{color:rgb(255, 106, 31)}}");
});
