// Steams Fenster auf dem Desktop in unserem Stil. Nur im Speicher: Steams Dateien bleiben, wie sie sind, ein Update
// überschreibt also nichts. Zwei Schichten: Farben tauscht farben.ts überall aus; Formen und das Ausblenden von
// Community, Neuigkeiten und Ähnlichem hängen an Steams Klassennamen und fallen weg, wenn die nicht mehr passen.
import { NAMEN } from "./anstrich-namen";
import { fits, sheetOf } from "./anstrich-stil";
import { recolorAll } from "./farben";
import { addGameInfo } from "./Spielinfo";
import { addShop } from "./ladenstil";
import { addTab } from "./Reiter";
import { Roms } from "./Roms";
import { Stores } from "./Stores";

declare const g_PopupManager: any;

const KEY = "heimspiel-anstrich-aus";
export const anstrichOn = () => !localStorage.getItem(KEY);

const TICK_MS = 100;
const READY_MS = 5000;
const CLASS = /\.(-?[\w-]+)/g;

function classesOf(doc: Document): Set<string> {
  const found = new Set<string>();
  const read = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules) as any[]) {
      if (rule.selectorText) for (const m of rule.selectorText.matchAll(CLASS)) found.add(m[1]);
      else if (rule.cssRules) read(rule.cssRules);
    }
  };
  for (const sheet of Array.from(doc.styleSheets)) {
    try {
      read(sheet.cssRules);
    } catch {
      // Noch nicht geladen.
    }
  }
  return found;
}

/** Ob alle Stile da sind; vorher fehlten scheinbar Namen. */
const loaded = (doc: Document) => {
  const links = [...doc.querySelectorAll<HTMLLinkElement>("link[rel=stylesheet]")];
  return links.length > 0 && links.every((l) => l.sheet);
};

const undo = new Map<Document, () => void>();
const timers = new Set<number>();
const state: { created?: { Unregister(): void }; css?: string } = {};

function dress(doc: Document, main: boolean) {
  if (undo.has(doc)) return;
  // Alle Fenster teilen sich dieselben Stile, einmal prüfen reicht.
  state.css ??= fits(classesOf(doc)) ? sheetOf(NAMEN) : "";
  const style = doc.createElement("style");
  style.textContent = state.css;
  doc.head.append(style);
  // Menüs gehen ständig auf und zu, ihnen genügt der Stil.
  const back = doc.body.classList.contains("ContextMenuPopupBody") ? undefined : recolorAll(doc);
  // Passt der Stil nicht, fehlt auch der Platz für die Zusätze.
  const extras = state.css && main ? [addGameInfo(doc), addTab(doc, "Meine Stores", Stores), addTab(doc, "Konsolen", Roms), addShop()] : [];
  undo.set(doc, () => (extras.forEach((gone) => gone()), style.remove(), back?.()));
  doc.defaultView?.addEventListener("unload", () => undo.delete(doc), { once: true });
}

/** Ein neues Fenster ist anfangs leer. Big Picture und was dazugehört, bleibt unberührt: Dort fehlt DesktopUI. */
function whenReady(popup: any) {
  const until = Date.now() + READY_MS;
  const timer = window.setInterval(() => {
    const doc: Document | undefined = popup?.window?.document;
    const ready = doc?.body?.classList.contains("DesktopUI") && loaded(doc) ? doc : undefined;
    if (!ready && Date.now() < until) return;
    window.clearInterval(timer);
    timers.delete(timer);
    if (!ready) return;
    try {
      dress(ready, /^SP Desktop/.test(popup.m_strName));
    } catch (e) {
      console.error("[heimspiel] Anstrich", e);
    }
  }, TICK_MS);
  timers.add(timer);
}

export function startAnstrich() {
  stopAnstrich();
  if (!anstrichOn()) return;
  state.created = g_PopupManager.AddPopupCreatedCallback(whenReady);
  for (const popup of g_PopupManager.GetPopups()) whenReady(popup);
}
export function stopAnstrich() {
  state.created?.Unregister();
  state.created = undefined;
  state.css = undefined;
  for (const t of timers) window.clearInterval(t);
  timers.clear();
  for (const back of undo.values()) {
    try {
      back();
    } catch {
      // Das Fenster gibt es nicht mehr.
    }
  }
  undo.clear();
}
export function setAnstrichOn(on: boolean) {
  if (on) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, "1");
  startAnstrich();
}
