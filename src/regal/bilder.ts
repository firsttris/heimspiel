// Cover laden, verkleinern und behalten; aus jedem werden die Farben des Rückens gelernt.
import { createMemory } from "./farben";
import { type Colors, type Ctx, type Picture, PLAIN, colorsOf, needsLarge } from "./print";
import type { Item } from "./types";

export const COVER_PX = 900;
/** Für die Rücken reicht ein kleines Cover, auch auf einem breiten Schuber. */
export const SMALL_PX = 300;
const MAX_PICTURES = 500;

/** Was noch lädt. */
interface Ticket {
  stop: boolean;
  image?: HTMLImageElement;
}
export type Pictures = ReturnType<typeof createPictures>;

/** `scratch`: eine kleine Fläche, auf der die Farben gezählt werden. */
export function createPictures(view: Window & typeof globalThis, scratch: Ctx) {
  const pictures = new Map<string, Promise<Picture | undefined>>();
  /** Nach Cover, denn die Nummern beginnen in jedem Regal von vorn. */
  const colors = new Map<string, Colors>();
  const coverOf = (it: Item) => it.small[0] ?? it.name;
  const memory = createMemory();
  const colorsFor = (it: Item) => colors.get(coverOf(it)) ?? memory.get(coverOf(it)) ?? PLAIN;
  function study(it: Item, p: Picture) {
    const cover = coverOf(it);
    if (colors.has(cover)) return;
    const found = colorsOf(scratch, p);
    colors.set(cover, found);
    memory.set(cover, found);
  }
  /** Die Stores liefern riesige Cover. Aus der Datei entpackt und verkleinert sie der Browser nebenher, ohne dass die Fahrt stockt. */
  const shrink = async (i: HTMLImageElement, resizeWidth: number): Promise<Picture> => {
    try {
      const file = await (await view.fetch(i.src, { cache: "force-cache" })).blob();
      return await view.createImageBitmap(file, { resizeWidth, resizeQuality: "high" });
    } catch {
      return i;
    }
  };
  /** Wer weit weiterspringt, wartet nicht auf die Cover dazwischen. */
  const pending = new Map<string, Ticket>();
  const load = (url: string, most: number, ticket?: Ticket) =>
    new Promise<Picture | undefined>((done) => {
      const i = new view.Image();
      i.crossOrigin = "anonymous";
      i.decoding = "async";
      // Das Cover zum Ansehen überholt die vielen kleinen.
      i.fetchPriority = most === SMALL_PX ? "auto" : "high";
      i.onload = () => done(i.width > 1.3 * most ? shrink(i, most) : i);
      i.onerror = () => done(undefined);
      i.src = url;
      if (ticket) ticket.image = i;
    });
  const keyOf = (urls: string[], most: number) => `${most} ${urls.join("|")}`;
  function cancel(it: Item) {
    const key = keyOf(it.small, SMALL_PX);
    const ticket = pending.get(key);
    if (!ticket) return;
    ticket.stop = true;
    pending.delete(key);
    pictures.delete(key);
    if (ticket.image) ticket.image.src = "";
  }
  function picture(urls: string[], most = Infinity): Promise<Picture | undefined> {
    const key = keyOf(urls, most);
    const known = pictures.get(key);
    if (known) {
      // Zuletzt gebrauchte nach hinten, die ältesten fallen heraus.
      pictures.delete(key);
      pictures.set(key, known);
      return known;
    }
    const ticket: Ticket = { stop: false };
    pending.set(key, ticket);
    const found = (async () => {
      let i: Picture | undefined;
      for (const url of urls) if (!i && !ticket.stop) i = await load(url, most, ticket);
      if (pending.get(key) === ticket) pending.delete(key);
      return i;
    })();
    pictures.set(key, found);
    // Beim nächsten Mal antwortet der Server vielleicht.
    void found.then((p) => !p && pictures.get(key) === found && pictures.delete(key));
    if (pictures.size > MAX_PICTURES) pictures.delete(pictures.keys().next().value!);
    return found;
  }
  async function small(it: Item & { n: number }) {
    const p = (needsLarge(it.n) && (await picture(it.large, COVER_PX))) || (await picture(it.small, SMALL_PX));
    if (p) {
      try {
        study(it, p);
      } catch {
        // Ein Bild ohne Freigabe dürfte auch nicht auf die Hülle.
        return undefined;
      }
    }
    return p;
  }
  return {
    picture,
    small,
    load,
    cancel,
    study,
    colorsFor,
    /** Ob noch etwas unterwegs ist. */
    busy: () => pending.size > 0,
    dispose() {
      memory.dispose();
      pictures.clear();
    },
  };
}
