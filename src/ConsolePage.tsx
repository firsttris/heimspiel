import { GamepadButton, GamepadEvent } from "@decky/ui";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Browse, step } from "./Browse";
import { Btn } from "./common";
import { GamePage } from "./GamePage";
import type { Info } from "./info";
import { Rom, RomSort, allConsoles, isRomRunning, launchRom, loadRoms, place, romApp, romApps, romInfo, setRomFavorite, useKonsolen } from "./konsolen";
import { playtime } from "./steam";

/** Je Konsole: Sortierung und zuletzt gewähltes Spiel, für die Rückkehr aus einem Spiel. */
const memory = new Map<string, { sort: RomSort; appid?: number }>();
const remembered = (id: string) => memory.get(id) ?? memory.set(id, { sort: "favorites" }).get(id)!;

const letter = (name: string) => {
  const c = name.trim().normalize("NFD")[0]?.toUpperCase() ?? "#";
  return /[A-Z]/.test(c) ? c : "#";
};

/** Die Spiele einer Konsole. */
export function ConsolePage() {
  const [id, setId] = useState(place.console ?? "");
  const [sort, setSort] = useState<RomSort>(remembered(id).sort);
  const [jump, setJump] = useState(0);
  const { version, error } = useKonsolen();
  const apps = useMemo(() => romApps(id, sort), [id, sort, version]);
  const now = allConsoles().find((c) => c.id === id);

  useEffect(() => {
    place.console = id;
    loadRoms(id).catch((e) => console.error("[heimspiel]", e));
  }, [id]);

  const onPick = useCallback((appid: number) => void (remembered(id).appid = appid), [id]);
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
  /** Zum nächsten oder vorigen Anfangsbuchstaben; sortiert dafür nach Namen. */
  const leap = (dir: number) => {
    const list = romApps(id, "name") ?? [];
    const m = remembered(id);
    const at = Math.max(0, list.findIndex((a) => a.appid === m.appid));
    const letters = [...new Set(list.map((a) => letter(a.display_name)))];
    if (!letters.length) return;
    const target = letters[(letters.indexOf(letter(list[at].display_name)) + dir + letters.length) % letters.length];
    m.appid = list.find((a) => letter(a.display_name) === target)?.appid;
    m.sort = "name";
    setSort("name");
    setJump((n) => n + 1);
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
      gridKey={`${id}-${sort}-${jump}`}
      start={remembered(id).appid}
      onPick={onPick}
      onSort={toggleSort}
      onButtonDown={onButtonDown}
      ratio={now?.ratio}
      empty={error ?? (apps ? "Hier ist noch nichts." : "Spiele werden gelesen …")}
      tabs={
        <div className="hs-subs">
          <span className="hs-key">L2</span>
          <b className="hs-place">{now?.label}</b>
          <span className="hs-key">R2</span>
          <span className="hs-hint">{apps ? `${apps.length.toLocaleString("de-DE")} Spiele  ·  ${sort === "name" ? "Nach Name" : "Zuletzt gespielt und Favoriten zuerst"}` : ""}</span>
          <span className="hs-key">L1</span>
          <span className="hs-hint">Buchstabe</span>
          <span className="hs-key">R1</span>
        </div>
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
