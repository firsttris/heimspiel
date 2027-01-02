// Die Schriften aus dem Regal, als Teil jedes Bildes.
import { readFileSync } from "node:fs";

const FONT_DIR = new URL("../../../regal/schriften/", import.meta.url);
const FONTS = {
  anton: "anton",
  barlow: "barlow-condensed",
  bebas: "bebas-neue",
  cinzel: "cinzel",
  fredoka: "fredoka",
  montserrat: "montserrat",
  orbitron: "orbitron",
  oswald: "oswald",
  playfair: "playfair-display",
  pixel: "press-start-2p",
  elite: "special-elite",
  vt: "vt323",
};
const loaded = new Map();
export const face = (f) => {
  if (!loaded.has(f)) loaded.set(f, readFileSync(new URL(`${FONTS[f]}.woff2`, FONT_DIR)).toString("base64"));
  return `@font-face{font-family:'${f}';src:url(data:font/woff2;base64,${loaded.get(f)}) format('woff2')}`;
};
