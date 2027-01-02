/** Nächtliche Pflege: sichern, aktualisieren, prüfen. Die Arbeit macht py/pflege.py, hier stehen Schalter und Stand. */
import { callable, toaster } from "@decky/api";
import { ButtonItem, Field, PanelSection, PanelSectionRow, ToggleField } from "@decky/ui";
import { useEffect, useState } from "react";

import { version } from "../package.json";

declare global {
  interface Window {
    heimspiel?: { version: string; error?: string };
  }
}

interface Change {
  at: number;
  name: string;
  from: string;
  to: string;
  back: boolean;
}
interface Care {
  on: boolean;
  at?: number;
  running: boolean;
  backup?: boolean;
  backedUp?: number;
  log: Change[];
  problems: string[];
  version: string;
}

const care = callable<[], Care>("care");
const careOn = callable<[on: boolean], Care>("care_on");
const careNow = callable<[], Care>("care_now");

const SEEN = "heimspiel-pflege-gemeldet";
const CHECK_MS = 30 * 60_000;
let timer: ReturnType<typeof setInterval> | undefined;

const when = (at?: number) => (at ? new Date(at * 1000).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : "noch nie");

/** Meldet sich nur, wenn etwas nicht klappt, und dann jedes Problem einmal. */
async function report() {
  const { problems } = await care();
  const text = problems.join("\n");
  if (text && text !== localStorage.getItem(SEEN)) toaster.toast({ title: "Pflege braucht dich", body: problems[0] });
  if (text) localStorage.setItem(SEEN, text);
  else localStorage.removeItem(SEEN);
}

export function startPflege() {
  window.heimspiel = { version };
  const check = () => void report().catch(() => undefined);
  check();
  timer = setInterval(check, CHECK_MS);
}

export function stopPflege() {
  clearInterval(timer);
}

export function Pflege() {
  const [state, setState] = useState<Care>();
  useEffect(() => void care().then(setState), []);
  if (!state) return null;
  const changes = state.log.map((c) => `${c.name} ${c.back ? `${c.from} lief nicht, wieder ${c.to}` : c.to}`);
  return (
    <PanelSection title="Updates & Sicherung">
      <PanelSectionRow>
        <ToggleField
          label="Nachts von allein"
          description="Player, Emulatoren und Heimspiel. War das Gerät aus, nach dem nächsten Einschalten; nie während eines Spiels."
          checked={state.on}
          onChange={(on) => void careOn(on).then(setState)}
        />
      </PanelSectionRow>
      <PanelSectionRow>
        <Field label={state.running ? "Läuft gerade" : `Zuletzt ${when(state.at)}`} description={changes.slice(0, 4).join(" · ") || "Alles aktuell"} />
      </PanelSectionRow>
      <PanelSectionRow>
        <Field label={`Gesichert ${when(state.backedUp)}`} description={state.backup === false ? "Keine Sicherung eingerichtet, siehe README" : undefined} />
      </PanelSectionRow>
      {state.problems.map((p) => (
        <PanelSectionRow key={p}>
          <Field label="Problem" description={p} />
        </PanelSectionRow>
      ))}
      <PanelSectionRow>
        <ButtonItem layout="below" disabled={state.running} description={`Heimspiel ${state.version}`} onClick={() => void careNow().then((s) => setState({ ...s, running: true }))}>
          Jetzt ausführen
        </ButtonItem>
      </PanelSectionRow>
    </PanelSection>
  );
}
