// Die Farben eines Covers bestimmen, wie der Rücken bedruckt ist. Gemerkt stehen sie sofort richtig da, noch bevor das
// Bild geladen ist. Statt der Adresse steht nur ihre Prüfsumme da, denn Adressen können Schlüssel tragen.
import type { Colors } from "./print";

const KEY = "heimspiel-huellen";
const MOST = 20000;
const SAVE_MS = 3000;

export function sum(text: string): string {
  let [a, b] = [0x811c9dc5, 0x1000193];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995);
    b ^= b >>> 13;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

export function createMemory() {
  let saved = new Map<string, string>();
  let timer = 0;
  try {
    saved = new Map(Object.entries(JSON.parse(localStorage.getItem(KEY) ?? "{}")));
  } catch {
    // Unlesbar: dann wird neu gelernt.
  }
  const save = () => {
    window.clearTimeout(timer);
    timer = 0;
    try {
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries([...saved].slice(-MOST))));
    } catch (e) {
      console.warn("[heimspiel] Farben der Hüllen", e);
    }
  };
  return {
    get(cover: string): Colors | undefined {
      const both = saved.get(sum(cover));
      return both ? { main: `#${both.slice(0, 6)}`, accent: `#${both.slice(6)}` } : undefined;
    },
    set(cover: string, { main, accent }: Colors) {
      const [key, both] = [sum(cover), main.slice(1) + accent.slice(1)];
      if (both.length !== 12 || saved.get(key) === both) return;
      saved.set(key, both);
      timer ||= window.setTimeout(save, SAVE_MS);
    },
    dispose: () => void (timer && save()),
  };
}
