// Rechnet alle Bilder der Demo aus (kunst.mjs) und legt sie unter dist/demo/medien ab, mit den Pfaden, die
// Heimspiel auf dem Gerät auch anfragt (py/medien.py). Vorhandenes bleibt, solange sich nichts geändert hat.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright-core";

import { CHANNELS, CONSOLES, FILMS, GAMES, MEDIA_ROWS, ROMS, STATIONS, SONGS, STORE_GAMES, slug } from "./daten.mjs";
import * as kunst from "./kunst.mjs";
import { reihe } from "./kunst/stift.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const MEDIA = join(HERE, "../../dist/demo/medien");

/** Die Farbe des Senders, aufgehellt; sein Zeichen steht auch groß hinter der Auswahl und soll dort nicht blenden. */
const light = (hex) =>
  `#${[1, 3, 5]
    .map((i) =>
      Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.45 + 255 * 0.55)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

function list() {
  const out = [];
  /** `type`: image/jpeg, oder image/png für alles Durchsichtige. */
  const add = (path, svg, type = "image/jpeg") => out.push({ path, svg, type });
  const png = (path, svg) => add(path, svg, "image/png");

  for (const g of [...GAMES, ...STORE_GAMES]) {
    const art = { title: g.name, motif: g.motif, variant: g.variant };
    add(`spiel/${g.id}/cover`, () => kunst.cover({ ...art, kicker: g.kicker || undefined, studio: g.studio }));
    add(`spiel/${g.id}/hero`, () => kunst.wide({ ...art }));
    png(`spiel/${g.id}/logo`, () => kunst.logo(art));
    for (const i of reihe(0, 4)) add(`spiel/${g.id}/bild${i}`, () => kunst.still({ ...art, index: i, hud: i % 2 === 0 }));
  }
  for (const c of CONSOLES) png(`schrift/${c.id}`, () => kunst.wordmark(c.label.replace(`${c.maker} `, "")));
  for (const c of CONSOLES) {
    const w = Math.round(c.ratio > 1 ? 900 : 600);
    const h = Math.round(w / c.ratio);
    for (const r of ROMS[c.id]) {
      const stem = `${r.system}/${r.path.replace(/\.[^./]*$/, "")}`;
      const art = { title: r.name, motif: r.motif, variant: r.variant };
      for (const kind of ["mini", "covers", "miximages"]) add(`${kind}/${stem}`, () => kunst.cover({ ...art, w, h }));
      for (const kind of ["fanart", "wide"]) add(`${kind}/${stem}`, () => kunst.wide({ ...art, w: 1600, h: 900 }));
      add(`screenshots/${stem}`, () => kunst.still({ ...art, index: 1, hud: true, w: 960 * 1, h: 720 }));
      add(`titlescreens/${stem}`, () => kunst.still({ ...art, index: 2, w: 960, h: 720 }));
      png(`marquees/${stem}`, () => kunst.logo(art));
    }
  }
  for (const f of FILMS) {
    const art = { title: f.title, motif: f.motif, variant: f.variant };
    add(`film/${f.slug}/poster`, () => kunst.cover({ ...art, kicker: f.kind === "series" ? "Die Serie" : undefined }));
    add(`film/${f.slug}/hinten`, () => kunst.wide(art));
    for (const s of f.seasons ?? []) add(`film/${f.slug}/staffel${s.season}`, () => kunst.cover({ ...art, variant: (f.variant + s.season - 1) % 3, kicker: `Staffel ${s.season}`, seed: `${f.title} ${s.season}` }));
    if (f.seasons) for (const i of reihe(0, 6)) add(`film/${f.slug}/folge${i}`, () => kunst.still({ ...art, index: i, w: 640, h: 360 }));
  }
  for (const c of [...CHANNELS, ...STATIONS]) png(`sender/${c.id}`, () => kunst.sender({ name: c.name, mark: c.mark, tone: c.radio ? "#fff" : light(c.color), ground: c.radio ? c.color : undefined, w: c.radio ? 400 : 640, h: 360 }));
  SONGS.forEach(([artist, title], i) => add(`lied/${i}`, () => kunst.cover({ title, motif: ["leuchtturm", "stadt", "wald", "synth"][i], w: 600, h: 600, studio: artist })));
  for (const [, , shows] of MEDIA_ROWS) {
    for (const s of shows) {
      const id = slug(s.title);
      const art = { title: s.title, motif: s.motif };
      add(`media/${id}/poster`, () => kunst.cover({ ...art, studio: s.sender }));
      add(`media/${id}/tile`, () => kunst.wide({ ...art, w: 640, h: 360, fx: 0.5 }));
      add(`media/${id}/bild`, () => kunst.wide(art));
    }
  }
  return out;
}

const hash = (s) => createHash("sha1").update(s).digest("hex").slice(0, 12);

export async function werke(executablePath = process.env.CHROME) {
  await mkdir(MEDIA, { recursive: true });
  const known = JSON.parse(await readFile(join(MEDIA, "stand.json"), "utf8").catch(() => "{}"));
  const todo = [];
  for (const { path, svg, type } of list()) {
    const source = svg();
    const key = hash(source);
    if (known[path] !== key) todo.push({ path, source, type, key });
  }
  for (const c of CONSOLES) {
    await mkdir(join(MEDIA, "art"), { recursive: true });
    await copyFile(join(HERE, `konsolen/${c.id}.webp`), join(MEDIA, `art/${c.id}`)).catch(() => console.warn(`ohne Bild: ${c.id}`));
  }
  if (!todo.length) return;
  console.log(`Zeichne ${todo.length} Bilder …`);
  const browser = await chromium.launch({ executablePath });
  try {
    const page = await browser.newPage();
    for (const { path, source, type, key } of todo) {
      const data = await page.evaluate(
        async ([svg, type]) => {
          const img = new Image();
          img.src = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
          await img.decode();
          const canvas = new OffscreenCanvas(img.naturalWidth, img.naturalHeight);
          canvas.getContext("2d").drawImage(img, 0, 0);
          URL.revokeObjectURL(img.src);
          const bytes = new Uint8Array(await (await canvas.convertToBlob({ type, quality: 0.9 })).arrayBuffer());
          // In Stücken: fromCharCode nimmt nicht beliebig viele Werte auf einmal.
          const text = Array.from({ length: Math.ceil(bytes.length / 0x8000) }, (_, i) => String.fromCharCode(...bytes.subarray(i * 0x8000, (i + 1) * 0x8000))).join("");
          return btoa(text);
        },
        [source, type],
      );
      await mkdir(dirname(join(MEDIA, path)), { recursive: true });
      await writeFile(join(MEDIA, path), Buffer.from(data, "base64"));
      known[path] = key;
    }
  } finally {
    await browser.close();
    await writeFile(join(MEDIA, "stand.json"), JSON.stringify(known));
  }
}
