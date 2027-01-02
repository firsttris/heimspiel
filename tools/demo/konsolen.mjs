// Rechnet die freigestellten Konsolenbilder in tools/demo/konsolen neu aus (nur nötig, wenn sich ein Modell ändert):
//   npm run build && CHROME=/pfad/zu/chrome node tools/demo/konsolen.mjs
import { mkdir, writeFile } from "node:fs/promises";

import { chromium } from "playwright-core";

import { bauen } from "./bauen.mjs";
import { CONSOLES } from "./daten.mjs";
import { CHROME_ARGS, starte } from "./server.mjs";

await bauen("konsolen-seite.ts", "../../dist/demo/konsolen.js");
const server = await starte(0);
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: CHROME_ARGS });
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(e));
  await page.goto(`${server.url}/leer.html`);
  await page.addScriptTag({ url: "/konsolen.js", type: "module" });
  await page.waitForFunction(() => window.foto);
  const out = new URL("konsolen/", import.meta.url);
  await mkdir(out, { recursive: true });
  for (const { id } of CONSOLES) await writeFile(new URL(`${id}.webp`, out), Buffer.from(await page.evaluate((x) => window.foto(x), id), "base64"));
} finally {
  await browser.close();
  server.close();
}
