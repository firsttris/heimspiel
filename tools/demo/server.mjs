// Liefert die Demo aus: die Seite, das Bündel, das Regal aus dist/regal und die gezeichneten Bilder.
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { bauen } from "./bauen.mjs";
import { MEDIA, werke } from "./werke.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
/** Ohne Videobeschleunigung: Mit ihr geht beim Trailer die Grafik verloren. */
export const CHROME_ARGS = ["--disable-accelerated-video-decode", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"];

const PAGES = {
  "/leer.html": '<!doctype html><meta charset="utf-8">',
  "/": '<!doctype html><html lang="de"><meta charset="utf-8"><title>Heimspiel – Demo</title><body><div id="root"></div><script type="module" src="/app.js"></script>',
};
const TYPES = { js: "text/javascript", json: "application/json", webp: "image/webp", woff2: "font/woff2", png: "image/png", jpg: "image/jpeg", webm: "video/webm" };
const sniff = (b) => (b[0] === 0x89 ? "image/png" : b[0] === 0xff ? "image/jpeg" : b.subarray(8, 12).toString() === "WEBP" ? "image/webp" : "application/octet-stream");

const inside = (base, path) => {
  const full = normalize(join(base, path));
  return full.startsWith(normalize(base)) ? full : undefined;
};
const file = (path) => {
  if (path.startsWith("/medien/regal/")) return inside(join(ROOT, "dist/regal"), path.slice("/medien/regal/".length));
  if (path.startsWith("/medien/")) return inside(MEDIA, path.slice("/medien/".length));
  return inside(join(ROOT, "dist/demo"), path.slice(1));
};

export async function starte(port) {
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, "http://demo").pathname);
      // Jede unbekannte Adresse ohne Endung ist eine Seite der Demo.
      if (PAGES[path]) return void res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(PAGES[path]);
      const data = await readFile(file(path));
      res.writeHead(200, { "content-type": TYPES[path.split(".").pop()] ?? sniff(data) }).end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(port, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => (server.closeAllConnections(), server.close()) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await werke();
  await bauen("app.tsx", "../../dist/demo/app.js");
  const { url } = await starte(Number(process.env.PORT) || 8765);
  console.log(`Demo läuft: ${url}\nSteuerung: Pfeile, Enter = A, Esc = B, X, Y, M = Menü, Q/E = L1/R1, Z/C = L2/R2, Tab = Auswahl, H = Steam-Menü, S = Suche. Beenden mit Strg+C.`);
}
