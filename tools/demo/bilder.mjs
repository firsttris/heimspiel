// Macht die Bildschirmfotos für README und Doku: npm run demo:bilder (CHROME=/pfad/zu/chrome).
// Einzelne: npm run demo:bilder -- regal suche
import { execFile } from "node:child_process";
import { mkdir, rm, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { chromium } from "playwright-core";

import { bauen } from "./bauen.mjs";
import { CHROME_ARGS, starte } from "./server.mjs";
import { werke } from "./werke.mjs";

const OUT = fileURLToPath(new URL("../../docs/bilder/", import.meta.url));
const FILMS = fileURLToPath(new URL("../../dist/demo/film/", import.meta.url));
const SIZE = { width: 1920, height: 1080 };
const MAX_PNG = 1.5 * 1024 * 1024;
const run = promisify(execFile);
const wait = (page, ms) => page.waitForTimeout(ms);

/** Tasten wie am Controller, siehe app.tsx; eine Zahl wartet so viele Millisekunden. */
async function tasten(page, ...keys) {
  for (const key of keys) {
    if (typeof key === "number") await wait(page, key);
    else {
      await page.keyboard.press(key);
      await wait(page, 300);
    }
  }
}
const times = (n, key) => Array(n).fill(key);
/** Die Reiter oben, wie oft R1 von „Start“ aus. */
const tab = (page, n) => tasten(page, ...times(n, "e"), 1500);
const [PC, KONSOLEN, FILME, TV, RADIO, MEDIATHEK] = [1, 2, 3, 4, 5, 6];

/** `lage`: die gemerkten Ansichten, als hätte man sie mit ☰ gewählt. */
const SHOTS = {
  start: { go: () => {} },
  "spiele-raster": { go: async (p) => (await tab(p, PC), await tasten(p, "ArrowRight", "ArrowRight", 800)) },
  "spiele-liste": { lage: { start: "list" }, go: async (p) => (await tab(p, PC), await tasten(p, "ArrowDown", "ArrowDown", "ArrowDown", 800)) },
  "spiel-detail": { go: async (p) => (await p.evaluate(() => window.demo.history.push("/library/app/900106")), await wait(p, 3000)) },
  // Eine Hülle herausgezogen, mit dem Cover nach vorn.
  regal: { lage: { start: "regal" }, go: async (p) => (await tab(p, PC), await tasten(p, 2500, ...times(3, "ArrowRight"), 1000, "Enter", 3000)) },
  "regal-huelle": { lage: { start: "regal" }, go: async (p) => (await tab(p, PC), await tasten(p, 2500, ...times(3, "ArrowRight"), 1000, "Enter", 2000, "Enter", 4000)) },
  vitrine: { lage: { konsolen: "vitrine" }, go: async (p) => (await tab(p, KONSOLEN), await tasten(p, 7000, "ArrowRight", "Enter", 3000)) },
  "konsole-karussell": { go: async (p) => (await tab(p, KONSOLEN), await tasten(p, 2000, "ArrowRight", 2500)) },
  // Die Konsole startet in der Demo nie; so bleibt Zeit, mitten im Einlegen auszulösen.
  "konsole-spiel": { lage: { konsolenspiele: "regal" }, go: async (p) => (await tab(p, KONSOLEN), await tasten(p, "ArrowRight", 1000, "Enter", 3500, "Enter", 2000, "Enter", 3000), await p.keyboard.press("Enter"), await wait(p, 2100)) },
  filme: { go: async (p) => (await tab(p, FILME), await tasten(p, "Tab", 1500)) },
  "serie-regal": { lage: { filme: "regal" }, go: async (p) => (await tab(p, FILME), await tasten(p, "Tab", "Tab", "Tab", 3500, "Enter", 2000, "Enter", 3000, "Enter", 4000)) },
  "film-detail": { go: async (p) => (await tab(p, FILME), await tasten(p, "Tab", 1200, "Enter", 3000)) },
  "live-tv": { lage: { tv: "grid" }, go: async (p) => (await tab(p, TV), await tasten(p, "ArrowRight", "ArrowRight", "ArrowRight", 1500)) },
  programm: { go: async (p) => (await tab(p, TV), await tasten(p, "ArrowDown", 1500)) },
  radio: { go: async (p) => (await tab(p, RADIO), await tasten(p, 2000, "Enter", 2500)) },
  mediathek: { go: async (p) => await tab(p, MEDIATHEK) },
  suche: {
    go: async (p) => {
      await tasten(p, "s", 500);
      await p.locator("#header input").fill("stern");
      await wait(p, 1500);
      await p.locator("#header input").press("Enter");
      await wait(p, 2500);
    },
  },
  "steam-menue": { go: async (p) => await tasten(p, "h", 2000) },
};

/** Bleibt ein PNG zu groß, bekommt es eine eigene Palette (braucht ffmpeg). */
async function shrink(file) {
  if ((await stat(file)).size <= MAX_PNG) return;
  const small = `${file}.klein.png`;
  await run("ffmpeg", ["-v", "error", "-y", "-i", file, "-vf", "split[a][b];[a]palettegen=max_colors=256:stats_mode=single[p];[b][p]paletteuse=dither=sierra2_4a:new=1", small]);
  await run("mv", [small, file]);
}

async function open(browser, url, lage = {}, video) {
  const context = await browser.newContext({ viewport: SIZE, locale: "de-DE", timezoneId: "Europe/Berlin", recordVideo: video && { dir: video, size: SIZE } });
  await context.addInitScript((views) => {
    localStorage.clear();
    for (const [area, shape] of Object.entries(views)) localStorage.setItem(`heimspiel-ansicht-${area}`, shape);
  }, lage);
  const page = await context.newPage();
  page.on("pageerror", (e) => console.error(e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().includes("404") && console.error(m.text().slice(0, 300)));
  await page.goto(url);
  await wait(page, 2000);
  return { context, page };
}

/** Eine kurze Fahrt durchs Regal: blättern, herausholen, aufklappen, zurück. */
async function video(browser, url) {
  await rm(FILMS, { recursive: true, force: true });
  const { context, page } = await open(browser, url, { start: "regal" }, FILMS);
  const begin = Date.now();
  await tab(page, PC);
  await wait(page, 2500);
  const lead = (Date.now() - begin) / 1000 + 2;
  await tasten(page, ...times(5, "ArrowRight"), 600, "Enter", 1800, "Enter", 3200, "Escape", 1200, "Escape", 1500, "ArrowRight", "ArrowRight", 1000);
  const film = page.video();
  await context.close();
  const raw = await film.path();
  await run("ffmpeg", ["-v", "error", "-y", "-ss", String(lead), "-i", raw, "-an", "-vf", "scale=1280:720", "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "36", "-threads", "2", `${OUT}regal.webm`]);
}

const wanted = process.argv.slice(2);
const names = wanted.length ? wanted : [...Object.keys(SHOTS), "video"];
await werke();
await bauen("app.tsx", "../../dist/demo/app.js");
await mkdir(OUT, { recursive: true });
const server = await starte(0);
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: CHROME_ARGS });
// let: ein Fehlschlag soll die übrigen Bilder nicht aufhalten
let failed = false;
try {
  for (const name of names) {
    try {
      if (name === "video") await video(browser, server.url);
      else {
        const shot = SHOTS[name];
        if (!shot) throw new Error("unbekanntes Bild");
        const { context, page } = await open(browser, server.url, shot.lage);
        await shot.go(page);
        await page.screenshot({ path: `${OUT}${name}.png` });
        await context.close();
        await shrink(`${OUT}${name}.png`);
      }
      console.log("fertig:", name);
    } catch (e) {
      failed = true;
      console.error("FEHLER:", name, e.message);
    }
  }
} finally {
  await browser.close();
  server.close();
}
process.exitCode = failed ? 1 : 0;
