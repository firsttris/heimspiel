// Fertig bedruckte Bretter. Beim nächsten Besuch steht ein Regal damit sofort da, statt jedes Cover einzeln zu laden.
import type { Item } from "./types";
import { sum } from "./farben";

/** Ändert sich, sobald die Rücken anders gezeichnet werden; kommt aus rollup.config.js. */
declare const DRUCK: string;
const STORE = "heimspiel-bretter";
const MOST = 400;
const QUALITY = 0.94;

/** Alles, was auf den Rücken eines Bretts zu sehen ist. Nur die Prüfsumme wird gespeichert, denn Adressen können Schlüssel tragen. */
export const nameOf = (list: Item[], w: number, h: number) =>
  sum(JSON.stringify([DRUCK, w, h, list.map(({ name, label, small, large, case: box, ...x }) => [name, label, small, large, box, (x as { tall?: number }).tall])]));

export function createShelves(view: Window & typeof globalThis) {
  const at = (name: string) => `${view.location.origin}/heimspiel-brett/${name}`;
  const open = () => view.caches.open(STORE);
  /** Was sich geändert hat oder lange niemand sah, fällt heraus: Die Ältesten stehen vorn. */
  const tidy = async () => {
    const store = await open();
    const all = await store.keys();
    await Promise.all(all.slice(0, Math.max(0, all.length - MOST)).map((x) => store.delete(x)));
  };
  return {
    async recall(name: string): Promise<ImageBitmap | undefined> {
      try {
        const found = await (await open()).match(at(name));
        return found && (await view.createImageBitmap(await found.blob()));
      } catch {
        return undefined;
      }
    },
    async keep(name: string, canvas: HTMLCanvasElement): Promise<void> {
      try {
        const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", QUALITY));
        if (!blob) return;
        await (await open()).put(at(name), new view.Response(blob));
        await tidy();
      } catch (e) {
        console.warn("[heimspiel] Bretter merken", e);
      }
    },
  };
}
