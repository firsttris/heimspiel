// neu-laden.mjs <port>: lädt Heimspiel in Decky neu, erst das Backend, dann die Oberfläche.
import { readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const port = process.argv[2];
const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = pages.find((p) => p.title === "SharedJSContext");
if (!page) throw new Error("Steam läuft nicht");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
const expression = `(async () => {
  await DeckyBackend.callable("loader/reload_plugin")("Heimspiel");
  await new Promise((r) => setTimeout(r, 1500));
  await DeckyPluginLoader.importPlugin("Heimspiel", "${version}", 1, true, 15000);
  return "neu geladen";
})()`;
ws.onmessage = (m) => {
  const { result } = JSON.parse(m.data);
  console.log(result.exceptionDetails?.exception?.description ?? result.result.value);
  process.exit(result.exceptionDetails ? 1 : 0);
};
ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } }));
