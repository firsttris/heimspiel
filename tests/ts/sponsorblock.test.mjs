import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const code = readFileSync(new URL("../../browser/sponsorblock.js", import.meta.url), "utf8");
const AD = { uuid: "a", category: "sponsor", start: 30, end: 60 };

/** Eine YouTube-Seite, auf der nur das Video und die Uhr echt tun; `tick` lässt den Zeitgeber einmal laufen. */
function page({ segments = [AD], live = false, ad = false } = {}) {
  const video = { currentTime: 0, duration: 600, paused: false };
  const node = () => ({ classList: { add() {}, remove() {} }, style: { setProperty() {} }, append() {} });
  const store = new Map();
  const world = {
    location: { pathname: "/watch", search: "?v=abcdefghijk" },
    URLSearchParams,
    clearTimeout() {},
    setTimeout: () => 1,
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
    document: {
      documentElement: node(),
      createElement: node,
      querySelector: (s) => (s.endsWith("video") ? video : s.endsWith(".ytp-live") ? live || null : s.endsWith(".ad-showing") ? ad || null : null),
    },
    addEventListener() {},
    CustomEvent: class {
      constructor(_, { detail }) {
        this.detail = detail;
      }
    },
    dispatchEvent: (e) => void (video.currentTime = Number(e.detail)),
    setInterval: (f) => void (world.tick = f),
    chrome: { runtime: { sendMessage: (_, answer) => answer(segments) } },
  };
  vm.runInNewContext(code, world);
  const at = (seconds) => {
    video.currentTime = seconds;
    world.tick();
    return video.currentTime;
  };
  world.tick();
  return { at, block: world.heimspielSponsorBlock };
}

test("überspringt Werbung im Video und sonst nichts", () => {
  const { at } = page();
  assert.equal(at(10), 10);
  assert.equal(at(30.1), 60);
  assert.equal(at(61), 61);
});
test("rückgängig zeigt den Abschnitt, ohne ihn gleich wieder zu überspringen", () => {
  const { at, block } = page();
  at(31);
  assert.equal(block.undo(), true);
  assert.equal(at(31), 31);
  assert.equal(block.undo(), false, "◀ spult danach wieder ganz normal");
});
test("ausgeschaltet, live und während YouTubes eigener Werbung bleibt alles, wie es ist", () => {
  const off = page();
  off.block.toggle();
  assert.equal(off.at(31), 31);
  assert.equal(page({ live: true }).at(31), 31);
  assert.equal(page({ ad: true }).at(31), 31);
});
test("Werbung bis zum Schluss springt nicht ins nächste Video", () => {
  const to = page({ segments: [{ ...AD, start: 500, end: 600 }] }).at(501);
  assert.ok(to < 600 && to > 599);
});
