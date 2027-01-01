import { cpSync } from "node:fs";

import deckyPlugin from "@decky/rollup";
import terser from "@rollup/plugin-terser";

/** Das Regal bringt eine 3D-Bibliothek mit. Es steht für sich und wird erst geladen, wenn man es öffnet. */
const regal = deckyPlugin({});
regal.input = "./src/regal/index.ts";
regal.plugins = [...regal.plugins.filter((p) => p.name !== "delete"), terser(), { name: "beilagen", writeBundle: () => { cpSync("regal", "dist/regal", { recursive: true }); cpSync("browser", "dist/browser", { recursive: true }); } }];
regal.output = { file: "dist/regal/regal.js", format: "esm" };

export default [deckyPlugin({}), regal];
