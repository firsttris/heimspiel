// Bündelt eine Seite der Demo mit den Rollup-Bausteinen, die @decky/rollup schon mitbringt. @decky/ui und
// @decky/api werden dabei durch die Nachbauten hier ersetzt.
import { fileURLToPath } from "node:url";

import commonjs from "@rollup/plugin-commonjs";
import json from "@rollup/plugin-json";
import { nodeResolve } from "@rollup/plugin-node-resolve";
import replace from "@rollup/plugin-replace";
import typescript from "@rollup/plugin-typescript";
import { rollup } from "rollup";

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const FAKES = { "@decky/ui": path("decky-ui.tsx"), "@decky/api": path("decky-api.ts") };

export async function bauen(input, file) {
  const bundle = await rollup({
    input: path(input),
    plugins: [
      { name: "nachbauten", resolveId: (id) => FAKES[id] },
      replace({ preventAssignment: true, values: { "process.env.NODE_ENV": JSON.stringify("production") } }),
      nodeResolve({ browser: true }),
      commonjs(),
      json(),
      typescript({
        tsconfig: false,
        include: [path("../../src/**"), path("./**")],
        compilerOptions: { jsx: "react-jsx", target: "es2022", module: "esnext", moduleResolution: "bundler", skipLibCheck: true, allowJs: false, resolveJsonModule: true },
        noEmitOnError: false,
      }),
    ],
    onwarn: (w, warn) => w.plugin === "typescript" || w.code === "THIS_IS_UNDEFINED" || w.code === "CIRCULAR_DEPENDENCY" || warn(w),
  });
  await bundle.write({ file: path(file), format: "esm", intro: 'const DRUCK = "demo";' });
  await bundle.close();
}
