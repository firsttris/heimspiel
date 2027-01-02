// Lädt die Logik aus src/ ohne Steam und ohne Decky: TypeScript wird übersetzt, fremde Module sind Platzhalter.
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

import ts from "typescript";

/** Was der Hintergrunddienst antwortet: je Aufruf eine Funktion. */
export const dienst = {};
export const meldungen = [];
export const Router = { MainRunningApp: undefined };
export const Navigation = { Navigate() {}, NavigateBack() {} };

globalThis.__heimspiel = {
  "@decky/api": {
    callable:
      (name) =>
      async (...args) =>
        dienst[name]?.(...args),
    toaster: { toast: (x) => meldungen.push(x) },
    fetchNoCors: async () => ({ ok: false, status: 503 }),
  },
  "@decky/ui": { Router, Navigation },
};
globalThis.window = globalThis;
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };

const names = { "@decky/api": ["callable", "toaster", "fetchNoCors", "addEventListener", "removeEventListener"], "@decky/ui": ["Router", "Navigation", "getReactRoot"], react: ["useEffect", "useState"], "react-icons/fa": ["FaUndo"] };
registerHooks({
  resolve(name, context, next) {
    if (names[name]) return { url: `platzhalter:${name}`, shortCircuit: true };
    if (name.startsWith(".") && !/\.(m?js|ts|json)$/.test(name) && context.parentURL?.includes("/src/")) return next(`${name}.ts`, context);
    return next(name, context);
  },
  load(url, context, next) {
    if (url.startsWith("platzhalter:")) {
      const name = url.slice("platzhalter:".length);
      return { format: "module", shortCircuit: true, source: `const m = globalThis.__heimspiel[${JSON.stringify(name)}] ?? {};\n${names[name].map((n) => `export const ${n} = m.${n};`).join("\n")}` };
    }
    if (!url.endsWith(".ts")) return next(url, context);
    const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
    return { format: "module", shortCircuit: true, source: outputText };
  },
});
