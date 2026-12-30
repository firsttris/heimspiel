import { GamepadButton, GamepadEvent, Navigation } from "@decky/ui";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Browse, step, useLayout } from "./Browse";
import { Btn } from "./common";
import { GamePage } from "./GamePage";
import type { Info } from "./info";
import type { Jump } from "./Items";
import { Rom, RomSort, allConsoles, isRomRunning, launchRom, loadRoms, place, romApp, romApps, romInfo, setRomFavorite, useKonsolen } from "./konsolen";
import { App, playtime } from "./steam";

/** Je Konsole: Sortierung und zuletzt gewähltes Spiel, für die Rückkehr aus einem Spiel. */
const memory = new Map<string, { sort: RomSort; appid?: number }>();
const remembered = (id: string) => memory.get(id) ?? memory.set(id, { sort: "favorites" }).get(id)!;

const letter = (name: string) => {
  const c = name.trim().normalize("NFD")[0]?.toUpperCase() ?? "#";
  return /[A-Z]/.test(c) ? c : "#";
};

const FRONT = "★";
/** Unter welchem Zeichen ein Spiel in der gezeigten Reihenfolge steht. */
const groupOf = (a: App, sort: RomSort) => (sort === "favorites" && a.own?.front ? FRONT : letter(a.display_name));

/** Die Spiele einer Konsole. */
export function ConsolePage() {
  const [id, setId] = useState(place.console ?? "");
  const [sort, setSort] = useState<RomSort>(remembered(id).sort);
  const [jump, setJump] = useState<Jump>();
  const [layout, toggleLayout] = useLayout("konsolenspiele");
  const { version, error } = useKonsolen();
  const apps = useMemo(() => romApps(id, sort), [id, sort, version]);
  /** Die Anfangsbuchstaben in gezeigter Reihenfolge, je mit dem ersten Spiel. */
  const groups = useMemo(() => {
    const found = new Map<string, number>();
    for (const a of apps ?? []) if (!found.has(groupOf(a, sort))) found.set(groupOf(a, sort), a.appid);
    return [...found].map(([id, appid]) => ({ id, appid }));
  }, [apps, sort]);
  const byId = useMemo(() => new Map((apps ?? []).map((a) => [a.appid, a])), [apps]);
  const groupAt = (appid?: number) => {
    const a = byId.get(appid ?? 0) ?? apps?.[0];
    return a ? groupOf(a, sort) : "";
  };
  const [, setShown] = useState("");
  const here = groupAt(remembered(id).appid);
  const now = allConsoles().find((c) => c.id === id);

  useEffect(() => {
    // Ohne gemerkte Konsole, etwa nach einem Neuladen des Plugins, gibt es hier nichts zu zeigen.
    if (!id) return Navigation.NavigateBack();
    place.console = id;
    loadRoms(id).catch((e) => console.error("[heimspiel]", e));
  }, [id]);

  // Neu gezeichnet wird nur, wenn der Buchstabe wechselt.
  const onPick = useCallback((appid: number) => {
    remembered(id).appid = appid;
    setShown(groupAt(appid));
  }, [id, byId, sort]);
  const order = useCallback((next: RomSort) => {
    const m = remembered(id);
    m.sort = next;
    m.appid = undefined;
    setSort(next);
  }, [id]);
  const toggleSort = useCallback(() => order(remembered(id).sort === "name" ? "favorites" : "name"), [id]);

  const go = (dir: number) => {
    const next = step(allConsoles(), id, dir);
    setId(next);
    setSort(remembered(next).sort);
  };
  /** Zum ersten Spiel des nächsten oder vorigen Buchstabens. */
  const leap = (dir: number) => {
    if (!groups.length) return;
    const target = step(groups, groupAt(remembered(id).appid), dir);
    const { appid } = groups.find((g) => g.id === target)!;
    remembered(id).appid = appid;
    setJump((old) => ({ appid, n: (old?.n ?? 0) + 1 }));
  };
  const onButtonDown = (e: GamepadEvent) => {
    const button = e.detail?.button;
    if (button === GamepadButton.TRIGGER_LEFT) go(-1);
    else if (button === GamepadButton.TRIGGER_RIGHT) go(1);
    else if (button === GamepadButton.BUMPER_LEFT) leap(-1);
    else if (button === GamepadButton.BUMPER_RIGHT) leap(1);
  };

  return (
    <Browse
      apps={apps ?? []}
      gridKey={`${id}-${sort}`}
      jump={jump}
      layout={layout}
      onLayout={toggleLayout}
      start={remembered(id).appid}
      onPick={onPick}
      onSort={toggleSort}
      onButtonDown={onButtonDown}
      ratio={now?.ratio}
      empty={error ?? (apps ? "Hier ist noch nichts." : "Spiele werden gelesen …")}
      tabs={
        <>
        <div className="hs-subs">
          <span className="hs-key">L2</span>
          <b className="hs-place">{now?.label}</b>
          <span className="hs-key">R2</span>
          <span className="hs-hint">{apps ? `${apps.length.toLocaleString("de-DE")} Spiele  ·  ${sort === "name" ? "Nach Name" : "Zuletzt gespielt und Favoriten zuerst"}` : ""}</span>
          <span className="hs-key">L1</span>
          <span className="hs-hint">Buchstabe</span>
          <span className="hs-key">R1</span>
        </div>
        {groups.length > 1 && (
          <div className="hs-abc">
            {groups.map((g) => (
              <span key={g.id} className={g.id === here ? "hs-on" : ""}>{g.id}</span>
            ))}
          </div>
        )}
        {jump && <div className="hs-letter" key={jump.n}>{here}</div>}
        </>
      }
    />
  );
}

function RomDetail({ rom }: { rom: Rom }) {
  const [info, setInfo] = useState<Info>();
  const [seconds, setSeconds] = useState(0);
  const [starting, setStarting] = useState(false);
  useKonsolen();
  useEffect(() => {
    let alive = true;
    romInfo(rom).then((x) => alive && (setInfo(x.info), setSeconds(x.seconds)), (e) => console.error("[heimspiel]", e));
    return () => {
      alive = false;
    };
  }, [rom]);
  const start = async () => {
    if (starting) return;
    setStarting(true);
    await launchRom(rom);
    window.setTimeout(() => setStarting(false), 5000);
  };
  const { own } = romApp(rom);
  const label = allConsoles().find((c) => c.id === rom.system)?.label ?? rom.system;
  const played = Math.round(seconds / 60);
  return (
    <GamePage
      name={rom.name}
      heroes={own!.heroes}
      logos={own!.logos}
      meta={[label, own!.status, played ? playtime(played) : ""].filter(Boolean).join("  ·  ")}
      info={info}
      quiet={starting || isRomRunning(rom)}
      buttons={
        <>
          <Btn main first onActivate={() => void start()}>
            <span className={starting ? "hs-pulse" : ""}>{starting ? "Startet …" : own!.action}</span>
          </Btn>
          <Btn onActivate={() => void setRomFavorite(rom, !rom.favorite)}>{rom.favorite ? "★  Favorit" : "☆  Favorit"}</Btn>
        </>
      }
    />
  );
}

export const RomPage = () => (place.rom ? <RomDetail key={`${place.rom.system}/${place.rom.path}`} rom={place.rom} /> : null);
