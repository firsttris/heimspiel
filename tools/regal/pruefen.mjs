// Prüft das gebaute Regal in einem unsichtbaren Browser: schnell und zufällig blättern, herausholen, aufklappen, zur Vitrine
// wechseln. Danach muss alles hell dastehen, genau eine Hülle orange sein, und unterwegs darf nichts abstürzen.
// Aufruf: npm run build && npm run regal [Saat]; RUNDEN=1 macht es kürzer, CHROME=<Pfad> nimmt einen anderen Browser, BILDER=<Ordner> legt Bilder ab.
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

import { chromium } from "playwright-core";

const dist = new URL("../../dist/regal/", import.meta.url).pathname;
const TYPES = { ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".woff2": "font/woff2" };
const COLORS = ["#27496d", "#7a2048", "#1f5f4a", "#8a8f98", "#3d3566", "#d8d4c8"];
/** Ein erfundenes Cover; jedes siebte fehlt, wie bei echten Servern auch. */
const cover = (n) => `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="850"><rect width="600" height="850" fill="${COLORS[n % COLORS.length]}"/><circle cx="300" cy="${250 + (n % 5) * 70}" r="170" fill="#ffffff55"/></svg>`;
const server = createServer(async (q, a) => {
  const path = normalize(new URL(q.url, "http://x").pathname);
  const n = /^\/cover\/(\d+)$/.exec(path)?.[1];
  if (path === "/") return a.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><style>body{margin:0;background:#000}canvas{width:100vw;height:100vh;display:block}</style>");
  if (n) return n % 7 === 6 ? a.writeHead(404).end() : a.writeHead(200, { "content-type": "image/svg+xml" }).end(cover(+n));
  try {
    const file = await readFile(join(dist, path));
    a.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(file);
  } catch {
    a.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));

let seed = +(process.argv[2] ?? 1) * 7919 + 1;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const pick = (a) => a[Math.floor(random() * a.length)];
const faults = [];
const steps = [];
const fault = (text) => {
  faults.push(text);
  console.log(`FEHLER ${text}\n  zuletzt: ${steps.slice(-12).join(" ")}`);
};

const { CHROME, BILDER, RUNDEN = "3", GPU } = process.env;
const browser = await chromium.launch({ ...(CHROME ? { executablePath: CHROME } : { channel: "chrome" }), args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", ...(GPU ? ["--use-angle=vulkan", "--enable-gpu"] : [])] });
const page = await browser.newPage({ viewport: GPU ? { width: 960, height: 540 } : { width: 480, height: 270 } });
page.on("pageerror", (e) => fault(`Absturz: ${e.stack}`));
page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && fault(`Meldung: ${m.text()}`));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.evaluate(async () => {
  const { createRegal } = await import("/regal.js");
  const regal = await createRegal({ view: window, base: location.origin, onHeld: (h) => (window.held = h) });
  document.body.append(regal.canvas);
  regal.resize();
  // Die Maße echter Hüllen aus src/cases.ts
  const dvd = { plastic: "#17171a", mark: "DVD", height: 1.9, depth: 1.32, width: 0.2, band: 0.035, foot: 0.035 };
  const game = { plastic: "#1c3550", mark: "STEAM", word: "STEAM", height: 1.84, depth: 1.19, width: 0.2, band: 0.1, foot: 0.03, discless: true };
  const make = (count, from) =>
    Array.from({ length: count }, (_, i) => ({
      id: i,
      name: `${["Nacht", "Der lange Weg", "Insel", "Zwei Brüder", "Sturm"][i % 5]} ${(from + i) * 37}`,
      small: [`/cover/${from + i}`],
      large: [`/cover/${from + i}`],
      group: String.fromCharCode(65 + Math.floor(i / 9)),
      case: i % 3 ? game : dvd,
      year: "1999",
      rating: "7,4",
    }));
  const consoles = [
    ["n64", "n64"],
    ["snes", "snes"],
    ["psx", "psx"],
    ["gc", "gc"],
    [undefined, undefined],
  ].map(([model, pad], i) => ({ model, pad, label: `Konsole ${i}`, sign: `Konsole ${i}`, group: "Test" }));
  Object.assign(window, { regal, films: make(150, 0), seasons: make(4, 200), consoles });
});

const wait = (ms) => page.waitForTimeout(ms);
const act = (name, arg) => {
  steps.push(arg === undefined ? name : `${name}(${arg})`);
  return page.evaluate(
    ([name, arg]) => {
      const stage = { backdrop: (i) => [`/cover/${i}`] };
      const all = {
        film: () => regal.show(films, arg),
        inside: () => regal.show(films, arg, { inside: true }),
        board: () => regal.show(films.slice(0, 9), arg, { stage: { ...stage, board: true } }),
        vitrine: () => regal.exhibit(consoles, arg),
        into: () => regal.carries(seasons, arg, true) && (regal.show(seasons, arg, { carry: "in", stage }), true),
        out: () => regal.show(films, arg, { carry: "back" }),
        open: () => regal.unfold({ title: "Titel", label: "Staffel", at: 1, lines: [1, 2, 3].map((n) => ({ n: `${n}`, text: `Folge ${n}` })) }),
        shut: () => regal.unfold(),
        near: () => regal.approach(true),
        choose: () => regal.choose(arg),
        front: () => regal.present(arg),
        pull: () => regal.pull(),
        push: () => regal.push(),
      };
      return all[name]();
    },
    [name, arg],
  );
};
/** Wie hell das Bild ist, und von wo bis wo etwas orange ist (0 bis 1). */
const look = async (name) => {
  const shot = await page.screenshot({ type: "png" });
  if (BILDER) await writeFile(join(BILDER, `${name}.png`), shot);
  return page.evaluate(async (data) => {
    const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const g = new OffscreenCanvas(i.width, i.height).getContext("2d");
    g.drawImage(i, 0, 0);
    const d = g.getImageData(0, 0, i.width, i.height).data;
    let [sum, from, to] = [0, 1, 0];
    for (let k = 0; k < d.length; k += 4) {
      sum += d[k] + d[k + 1] + d[k + 2];
      if (d[k] > 225 && d[k + 1] > 70 && d[k + 1] < 150 && d[k + 2] < 80) {
        const x = ((k / 4) % i.width) / i.width;
        [from, to] = [Math.min(from, x), Math.max(to, x)];
      }
    }
    return { bright: sum / (d.length / 4) / 765, orange: to - from };
  }, shot.toString("base64"));
};
const wrong = ({ bright, orange }, marked) => {
  if (bright < 0.05) return `alles dunkel (${bright.toFixed(3)})`;
  if (marked && orange < 0) return "keine Hülle ist markiert";
  if (marked && orange > 0.14) return `Orange steht an mehreren Hüllen (${orange.toFixed(2)})`;
  return undefined;
};
/** Ohne Grafikkarte dauert alles länger; darum zählt erst, was nach einer Weile noch falsch ist. */
const check = async (name, marked) => {
  let [seen, bad] = [await look(name), ""];
  for (let i = 0; i < 20 && (bad = wrong(seen, marked)); i++) {
    await wait(1000);
    seen = await look(name);
  }
  if (bad) fault(`${name}: ${bad}`);
  console.log(`${name}: hell ${seen.bright.toFixed(2)}, orange ${seen.orange.toFixed(2)}`);
};
const flick = async (count) => {
  let at = Math.floor(random() * 150);
  for (let i = 0; i < count; i++) {
    at = Math.max(0, Math.min(149, at + pick([1, 1, 1, -1, 25, -25])));
    await act("choose", at);
    if (random() < 0.15) await act(pick(["pull", "push"]));
    await wait(pick([10, 30, 90, 200]));
  }
  return at;
};

await act("film", 0);
await wait(3500);
await check("anfang", true);
// Ob die Hülle links oder rechts im Regal steckt: Herausgeholt steht sie immer an derselben Stelle.
const places = [];
for (const i of [1, 12, 24, 40]) {
  await act("choose", i);
  await wait(600);
  await act("pull");
  await page.waitForFunction((i) => window.held?.id === i, i, { timeout: 30000 }).catch(() => fault(`Hülle ${i} kam nicht heraus`));
  places.push(await page.evaluate(() => (held.left + held.right) / 2 / innerWidth));
  if (BILDER) {
    await wait(1500);
    await look(`heraus-${i}`);
  }
}
console.log(`herausgeholt bei ${places.map((x) => x.toFixed(3)).join(" ")}`);
if (Math.max(...places) - Math.min(...places) > 0.005) fault("Herausgeholte Hüllen stehen an verschiedenen Stellen");
for (let round = 1; round <= +RUNDEN; round++) {
  const at = await flick(25);
  await act("push");
  await wait(2500);
  await check(`blaettern-${round}`, true);
  await act("pull");
  await wait(pick([300, 1500]));
  if (!(await act("into", 1))) fault("Die Hülle in der Hand ließ sich nicht öffnen");
  await wait(pick([100, 900]));
  await act("open");
  await wait(2200);
  await check(`offen-${round}`);
  await act("shut");
  await wait(pick([50, 800]));
  await act("out", at);
  await wait(pick([100, 1500]));
  // Mitten im Blättern weg: Hier griff einmal ein alter Zeitgeber ins Leere.
  await flick(4);
  await act("vitrine", 1);
  await wait(pick([300, 1500]));
  for (const i of [2, 3, 4, 0]) {
    await act("choose", i);
    await wait(60);
  }
  await act("front", true);
  await wait(2000);
  await check(`vitrine-${round}`);
  await act("near");
  await wait(480);
  await act("inside", 3);
  await flick(3);
  await act("vitrine", 0);
  await wait(700);
  await act(pick(["film", "board"]), 2);
  await wait(3000);
  await check(`zurueck-${round}`, true);
  await act("film", at);
  await wait(300);
}
await page.evaluate(() => regal.dispose());
await wait(500);
await browser.close();
server.close();
console.log(faults.length ? `${faults.length} Fehler` : `Alles in Ordnung (${steps.length} Schritte)`);
process.exit(faults.length ? 1 : 0);
