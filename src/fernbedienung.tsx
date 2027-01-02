// Die Fernbedienung des Fernsehers: gibt ihre Tasten an Steams Oberfläche weiter und zeigt unten, was sie tun. Sie hat nur
// Pfeile, Mitte, Zurück und Play/Pause; was sonst auf X, Y und ☰ liegt, steht in einem Menü auf Play/Pause.
import { addEventListener, removeEventListener } from "@decky/api";
import { GamepadButton, Menu, MenuItem, Router, showContextMenu } from "@decky/ui";

declare const FocusNavController: any;
declare const SteamClient: any;

const KEYS: Record<string, GamepadButton> = {
  hoch: GamepadButton.DIR_UP,
  runter: GamepadButton.DIR_DOWN,
  links: GamepadButton.DIR_LEFT,
  rechts: GamepadButton.DIR_RIGHT,
  ok: GamepadButton.OK,
  zurück: GamepadButton.CANCEL,
};
const MORE = [GamepadButton.SECONDARY, GamepadButton.OPTIONS, GamepadButton.START, GamepadButton.SELECT];
const GAMEPAD = 1;
const ON = "hs-fern";
const css = `
.${ON} .hs-key { visibility: hidden; }
#Footer.${ON} > div:not(.hsf) { visibility: hidden; }
#Footer.${ON} { position: relative; }
.hsf { position: absolute; inset: 0; display: flex; align-items: center; justify-content: flex-end; gap: 3vh; padding: 0 3.4vw; font-size: 1.75vh; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: #f4f1ee; }
.hsf span { display: flex; align-items: center; gap: 1.1vh; white-space: nowrap; }
.hsf i { display: grid; place-items: center; height: 2.9vh; min-width: 2.9vh; padding: 0 0.9vh; border-radius: 99px; background: #f4f1ee; color: #0b0b0d; font-style: normal; font-weight: 800; font-size: 1.55vh; letter-spacing: 0; }
.hsf svg { height: 1.7vh; display: block; }`;
const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4 4 9l5 5M4 9h10a5.5 5.5 0 0 1 0 11H8"/></svg>';
const PLAY = '<svg viewBox="0 0 34 24" fill="currentColor"><path d="M2 3v18l14-9zM20 3h4v18h-4zM28 3h4v18h-4z"/></svg>';

const mainWindow = () => Router.WindowStore?.GamepadUIMainWindowInstance as any;
const node = () => {
  const c = FocusNavController;
  return (c.GetActiveContext?.() ?? c.m_ActiveContext ?? c.m_LastActiveContext)?.m_LastActiveNavTree?.GetLastFocusedNode?.();
};
/** Was die Tasten gerade tun, so wie Steam es unten anzeigen würde. */
const labels = (): Record<number, unknown> => {
  const n = node();
  return n?.GetActiveActionDescriptions?.() ?? n?.m_Properties?.actionDescriptionMap ?? {};
};
const words = (all: Record<number, unknown>, button: GamepadButton) => (typeof all[button] === "string" ? (all[button] as string) : undefined);

const press = (button: GamepadButton, again = false) => {
  FocusNavController.DispatchVirtualGamepad("vgp_onbuttondown", { button, source: GAMEPAD, is_repeat: again });
  FocusNavController.DispatchVirtualGamepad("vgp_onbuttonup", { button, source: GAMEPAD });
};

/** Schultertasten stehen auf den Seiten selbst statt unten; die der Reiter braucht es nicht, dorthin führen die Pfeile. */
function shoulders(doc: Document | undefined): { button: GamepadButton; label: string }[] {
  const signs = Array.from(doc?.querySelectorAll<HTMLElement>(".hs-key") ?? []).filter((e) => !e.closest(".hs-tabs") && e.getClientRects().length);
  const beside = signs.find((e) => e.textContent === "R1")?.parentElement;
  const what = /Staffel/.test(beside?.textContent ?? "") ? "Staffel" : "Reihe";
  return [
    ...(beside
      ? [
          { button: GamepadButton.BUMPER_RIGHT, label: `Nächste ${what}` },
          { button: GamepadButton.BUMPER_LEFT, label: `Vorige ${what}` },
        ]
      : []),
    ...(signs.some((e) => e.textContent === "R2")
      ? [
          { button: GamepadButton.TRIGGER_RIGHT, label: "Nächster Buchstabe" },
          { button: GamepadButton.TRIGGER_LEFT, label: "Voriger Buchstabe" },
        ]
      : []),
  ];
}

function more() {
  const all = labels();
  const parent = node()?.Element as HTMLElement | undefined;
  const extra = MORE.flatMap((button) => {
    const label = words(all, button);
    return label ? [{ button, label }] : [];
  }).concat(shoulders(mainWindow()?.BrowserWindow?.document));
  // Erst wenn das Menü zu ist, steht die Auswahl wieder dort, wofür die Taste gilt.
  const later = (run: () => void) => () => window.setTimeout(run, 200);
  showContextMenu(
    <Menu label="Mehr">
      {extra.map(({ button, label }) => (
        <MenuItem key={button} onClick={later(() => press(button))}>
          {label}
        </MenuItem>
      ))}
      <MenuItem key="menue" onClick={later(() => mainWindow()?.MenuStore?.OpenMainMenu?.())}>
        Steam-Menü
      </MenuItem>
    </Menu>,
    parent,
  );
}

let on = false;
let watcher: MutationObserver | undefined;
let bar: HTMLElement | undefined;
let style: HTMLElement | undefined;

function draw() {
  const all = labels();
  const back = words(all, GamepadButton.CANCEL) ?? "Zurück";
  // Knöpfe ohne eigene Beschreibung lösen trotzdem etwas aus; null heißt ausdrücklich: nichts.
  const ok = all[GamepadButton.OK] === null ? undefined : (words(all, GamepadButton.OK) ?? "Auswählen");
  const items: [string, string][] = [[PLAY, "Mehr"], ...(ok ? [["OK", ok] as [string, string]] : []), [BACK, back]];
  const key = JSON.stringify(items);
  if (!bar || bar.dataset.key === key) return;
  bar.dataset.key = key;
  bar.replaceChildren(
    ...items.map(([sign, label]) => {
      const span = bar!.ownerDocument.createElement("span");
      const i = bar!.ownerDocument.createElement("i");
      i.innerHTML = sign;
      span.append(i, label);
      return span;
    }),
  );
}

function show() {
  const doc: Document | undefined = mainWindow()?.BrowserWindow?.document;
  const footer = doc?.getElementById("Footer");
  if (!doc || !footer) return;
  if (!bar?.isConnected || bar.parentElement !== footer) {
    hide();
    style = Object.assign(doc.createElement("style"), { textContent: css });
    bar = Object.assign(doc.createElement("div"), { className: "hsf" });
    doc.head.append(style);
    footer.append(bar);
    // Steam schreibt seine Zeile bei jeder neuen Auswahl um; dann stimmt auch unsere nicht mehr.
    watcher = new MutationObserver(draw);
    for (const own of Array.from(footer.children)) if (own !== bar) watcher.observe(own, { childList: true, subtree: true, characterData: true });
  }
  footer.classList.add(ON);
  doc.documentElement.classList.add(ON);
  on = true;
  draw();
}

/** Zurück zu Steams Anzeige, sobald jemand einen Controller nimmt. */
function hide() {
  watcher?.disconnect();
  bar?.parentElement?.classList.remove(ON);
  bar?.ownerDocument.documentElement.classList.remove(ON);
  bar?.remove();
  style?.remove();
  watcher = bar = style = undefined;
  on = false;
}

/** Ob Steams Bildschirmschoner läuft. Weg schickt ihn py/cec.py mit jeder Taste. */
const asleep = (): boolean => (FocusNavController.m_rgAllContexts ?? []).flatMap((c: any) => c.m_rgGamepadNavigationTrees ?? []).some((t: any) => /^Screensaver/.test(t.m_ID ?? "") && t.m_Root?.Element?.isConnected);

function pressed(key: string, again: boolean) {
  // Die Taste, die ihn beendet, tut sonst nichts, wie beim Controller.
  if (asleep()) return;
  // Im Spiel bleibt die Fernbedienung aus; Player und Browser holen sich ihre Tasten selbst.
  if (Router.MainRunningApp) return;
  try {
    if (key === "play") more();
    else if (KEYS[key]) press(KEYS[key], again);
    show();
  } catch (e) {
    console.error("[heimspiel] Fernbedienung", e);
  }
}

let pads: { unregister(): void } | undefined;
export function startFernbedienung() {
  addEventListener<[string, boolean]>("fernbedienung", pressed);
  pads = SteamClient.Input.RegisterForControllerInputMessages(() => on && hide());
}
export function stopFernbedienung() {
  removeEventListener<[string, boolean]>("fernbedienung", pressed);
  pads?.unregister();
  hide();
}
