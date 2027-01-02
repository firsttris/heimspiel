import { createHash } from "node:crypto";
import { cpSync, readFileSync } from "node:fs";

import deckyPlugin from "@decky/rollup";
import terser from "@rollup/plugin-terser";

/** Das Regal bringt eine 3D-Bibliothek mit. Es steht für sich und wird erst geladen, wenn man es öffnet. */
const regal = deckyPlugin({});
regal.input = "./src/regal/index.ts";
regal.plugins = [
  ...regal.plugins.filter((p) => p.name !== "delete"),
  terser(),
  {
    name: "beilagen",
    writeBundle: () => {
      cpSync("regal", "dist/regal", { recursive: true });
      cpSync("browser", "dist/browser", { recursive: true });
    },
  },
];
/** Gemerkte Bretter gelten nur, solange die Rücken gleich gezeichnet werden. */
const print = createHash("sha256")
  .update(["print", "shape"].map((x) => readFileSync(`src/regal/${x}.ts`, "utf8")).join(""))
  .digest("hex")
  .slice(0, 12);
regal.output = { file: "dist/regal/regal.js", format: "esm", intro: `const DRUCK = "${print}";` };

export default [deckyPlugin({}), regal];
