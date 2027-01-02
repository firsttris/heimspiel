import { GamepadButton, GamepadEvent, Navigation } from "@decky/ui";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Browse, SHELVED, step, useLayout } from "./Browse";
import { Btn } from "./common";
import { GamePage } from "./GamePage";
import { LAYOUT_LABELS } from "./Items";
import type { Info } from "./info";
import { Rom, RomSort, allConsoles, isRomRunning, launchRom, loadRoms, place, romApp, romApps, romInfo, setRomFavorite, useKonsolen } from "./konsolen";
import { way } from "./Regal";
import { App, playtime } from "./steam";

/** Je Konsole: Sortierung und zuletzt gewähltes Spiel, für die Rückkehr aus einem Spiel. */
const memory = new Map<string, { sort: RomSort; appid?: number }>();
const remembered = (id: string) => memory.get(id) ?? memory.set(id, { sort: "favorites" }).get(id)!;

const FROM_CABINET = ["regal", "grid", "list"] as const;
const isFront = (a: App) => !!a.own?.front;

/** Die Spiele einer Konsole. */
export function ConsolePage() {
  const [id, setId] = useState(place.console ?? "");
  const [sort, setSort] = useState<RomSort>(remembered(id).sort);
  // Aus der Vitrine fährt man in ein Regal; welche Ansicht man dort will, merkt es sich getrennt.
  const [inside] = useState(way.inside);
  const [layout, toggleLayout, nextLayout] = useLayout(inside ? "vitrinenspiele" : "konsolenspiele", inside ? FROM_CABINET : SHELVED);
  const { version, error } = useKonsolen();
  const apps = useMemo(() => romApps(id, sort), [id, sort, version]);
  const now = allConsoles().find((c) => c.id === id);

  useEffect(() => {
    // Ohne gemerkte Konsole, etwa nach einem Neuladen des Plugins, gibt es hier nichts zu zeigen.
    if (!id) return Navigation.NavigateBack();
    place.console = id;
    loadRoms(id).catch((e) => console.error("[heimspiel]", e));
  }, [id]);

  const onPick = useCallback((appid: number) => void (remembered(id).appid = appid), [id]);
  const order = useCallback(
    (next: RomSort) => {
      const m = remembered(id);
      m.sort = next;
      m.appid = undefined;
      setSort(next);
    },
    [id],
  );
  const toggleSort = useCallback(() => order(remembered(id).sort === "name" ? "favorites" : "name"), [id]);

  const go = (dir: number) => {
    const next = step(allConsoles(), id, dir);
    setId(next);
    setSort(remembered(next).sort);
  };
  const onButtonDown = (e: GamepadEvent) => {
    const button = e.detail?.button;
    if (button === GamepadButton.BUMPER_LEFT) go(-1);
    else if (button === GamepadButton.BUMPER_RIGHT) go(1);
  };

  return (
    <Browse
      apps={apps ?? []}
      gridKey={`${id}-${sort}`}
      front={sort === "favorites" ? isFront : undefined}
      letters
      layout={layout}
      onLayout={toggleLayout}
      layoutLabel={LAYOUT_LABELS[nextLayout]}
      start={remembered(id).appid}
      onPick={onPick}
      onSort={toggleSort}
      onButtonDown={onButtonDown}
      ratio={now?.ratio}
      loading={!apps && !error}
      empty={error ?? "Hier ist noch nichts."}
      tabs={
        <div className="hs-subs">
          <span className="hs-key">L1</span>
          <b className="hs-place">{now?.label}</b>
          <span className="hs-key">R1</span>
          <span className="hs-hint">{apps ? `${apps.length.toLocaleString("de-DE")} Spiele  ·  ${sort === "name" ? "Nach Name" : "Zuletzt gespielt und Favoriten zuerst"}` : ""}</span>
        </div>
      }
    />
  );
}

function RomDetail({ rom }: { rom: Rom }) {
  const [info, setInfo] = useState<Info>();
  const [loading, setLoading] = useState(true);
  const [seconds, setSeconds] = useState(0);
  const [starting, setStarting] = useState(false);
  useKonsolen();
  useEffect(() => {
    let alive = true;
    romInfo(rom)
      .then(
        (x) => alive && (setInfo(x.info), setSeconds(x.seconds)),
        (e) => console.error("[heimspiel]", e),
      )
      .finally(() => alive && setLoading(false));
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
      loading={loading}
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
