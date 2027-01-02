// Meldet, welche von Steams Klassennamen aus src/anstrich-namen.ts es im neuesten öffentlich archivierten Steam nicht
// mehr gibt: node tools/anstrich-pruefen.mjs. Läuft auch wöchentlich, siehe .github/workflows/anstrich.yml.
import { readFileSync } from "node:fs";

const ORDNER = "https://api.github.com/repos/SteamDatabase/SteamTracking/contents/ClientExtracted/steamui/css";
const namen = [...readFileSync(new URL("../src/anstrich-namen.ts", import.meta.url), "utf8").matchAll(/^ {2}(\w+): "([\w-]+)",$/gm)];
const holen = async (url) => {
  const headers = process.env.GITHUB_TOKEN && url.startsWith("https://api.github.com/") ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};
  const antwort = await fetch(url, { headers, signal: AbortSignal.timeout(50_000) });
  if (!antwort.ok) throw new Error(`${url}: ${antwort.status}`);
  return antwort;
};

const dateien = (await (await holen(ORDNER)).json()).filter((d) => d.name.endsWith(".css"));
const css = (await Promise.all(dateien.map(async (d) => (await holen(d.download_url)).text()))).join("\n");
const klassen = new Set([...css.matchAll(/\.(-?[\w-]+)/g)].map((m) => m[1]));
const fehlt = namen.filter(([, , steam]) => !klassen.has(steam)).map(([, name]) => name);
if (!namen.length) throw new Error("Keine Namen gelesen");
console.log(`${namen.length - fehlt.length} von ${namen.length} Namen gibt es noch.${fehlt.length ? ` Es fehlen: ${fehlt.join(", ")}` : ""}`);
process.exitCode = fehlt.length ? 1 : 0;
