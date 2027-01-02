// Schnellmenü („…“) und Benachrichtigungen in unseren Farben. Steam vergibt bei jedem Update neue Klassennamen; darum
// werden nicht Bauteile angesprochen, sondern in den Farbregeln dieser Fenster Steams Blautöne ausgetauscht.
import { getReactRoot } from "@decky/ui";

const WINDOWS = /^(QuickAccess|notificationtoasts)/;
const COLOR = /rgba?\((\d+), (\d+), (\d+)(, [\d.]+)?\)/g;
const EXTRA = `
[class*=tab_] .DialogButton { border-radius: 1.2vh !important; }
.DialogButton.gpfocus { background: #ff6a1f !important; color: #140800 !important; }
`;

/** Leuchtendes Blau wird orange, blaugraue Flächen und Schriften werden neutral; alles andere bleibt. `deep`: für den Shop, dort ist fast jeder
 * Link hellblau und bleibt deshalb neutral, dafür wird auch sattes Dunkelblau grau. */
export function recolor(r: number, g: number, b: number, deep = false): [number, number, number] | undefined {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (b !== max || g < r || b - min < 3) return undefined;
  if (max > 120 && (max - min) / max > (deep ? 0.7 : 0.55)) return [255, 106, 31];
  if (!deep && (max - min) / max > 0.55 && max > 60) return undefined;
  // Die dunkelsten Flächen sollen so schwarz sein wie bei uns.
  const grey = max < 32 ? 11 : Math.round((r + g + b) / 3) - (max < 90 ? 3 : 0);
  return [grey, grey, Math.min(255, grey + 2)];
}

export const swap = (css: string, deep = false) =>
  css.replace(COLOR, (all, r, g, b, alpha = "") => {
    const c = recolor(Number(r), Number(g), Number(b), deep);
    return c ? `rgb${alpha ? "a" : ""}(${c.join(", ")}${alpha})` : all;
  });

const undo: (() => void)[] = [];
let done = new WeakSet<CSSStyleSheet>();

function paint(rules: CSSRuleList, back = undo) {
  for (const rule of Array.from(rules) as any[]) {
    const old: string | undefined = rule.style?.cssText;
    const next = old && swap(old);
    if (old && next !== old) {
      rule.style.cssText = next;
      back.push(() => (rule.style.cssText = old));
    }
    if (rule.cssRules) paint(rule.cssRules, back);
  }
}

function paintAll(doc: Document) {
  for (const sheet of Array.from(doc.styleSheets)) {
    if (done.has(sheet)) continue;
    try {
      paint(sheet.cssRules);
      done.add(sheet);
    } catch {
      // Noch nicht geladen; beim nächsten Mal.
    }
  }
}

/** Tauscht die Farben eines ganzen Fensters; zurück kommt, was es rückgängig macht. */
export function recolorAll(doc: Document): () => void {
  const back: (() => void)[] = [];
  for (const sheet of Array.from(doc.styleSheets)) {
    try {
      paint(sheet.cssRules, back);
    } catch {
      // Noch nicht geladen.
    }
  }
  return () => back.reverse().forEach((b) => b());
}

/** Die Fenster hängen als eigene Dokumente in Steams Baum. */
function documents(): Set<Document> {
  const found = new Set<Document>();
  const stack: any[] = [getReactRoot(document.getElementById("root") as any)];
  while (stack.length) {
    const fiber = stack.pop();
    if (!fiber) continue;
    const doc: Document | undefined = fiber.memoizedProps?.ownerWindow?.document ?? fiber.stateNode?.containerInfo?.ownerDocument;
    if (doc && WINDOWS.test(doc.title)) found.add(doc);
    stack.push(fiber.sibling, fiber.child);
  }
  return found;
}

const watched = new Map<Document, MutationObserver>();
let timer: number | undefined;

function scan() {
  try {
    for (const doc of documents()) {
      if (watched.has(doc)) continue;
      const style = doc.createElement("style");
      style.textContent = EXTRA;
      doc.head.append(style);
      paintAll(doc);
      // Steam lädt Stile nach, etwa beim Öffnen eines Bereichs.
      const observer = new MutationObserver((changes) => {
        for (const c of changes) for (const n of Array.from(c.addedNodes)) n.addEventListener("load", () => paintAll(doc), { once: true });
        paintAll(doc);
      });
      observer.observe(doc.head, { childList: true });
      watched.set(doc, observer);
      undo.push(() => style.remove());
    }
  } catch (e) {
    console.error("[heimspiel] Farben", e);
  }
}

export function startFarben() {
  stopFarben();
  scan();
  timer = window.setInterval(scan, 5000);
}
export function stopFarben() {
  window.clearInterval(timer);
  for (const o of watched.values()) o.disconnect();
  watched.clear();
  for (const back of undo.splice(0).reverse()) {
    try {
      back();
    } catch {
      // Das Fenster gibt es nicht mehr.
    }
  }
  done = new WeakSet();
}
