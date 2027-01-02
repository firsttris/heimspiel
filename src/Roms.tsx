// Der Reiter „Konsolen“ im Steam-Fenster auf dem Desktop. In Steams eigener Liste stehen Konsolenspiele nicht.
import { useEffect, useMemo, useState } from "react";

import { Cell } from "./Angaben";
import type { Info } from "./info";
import { type Rom, isRomRunning, launchRom, loadConsoles, loadRoms, myRomApps, romApp, romApps, romInfo, searchRoms, setRomFavorite, shortConsoles, useKonsolen } from "./konsolen";
import { Overview, Sheet, type Tile } from "./Reiter";
import { Facts } from "./Spielinfo";
import { type App, playtime } from "./steam";

const LOOK_MS = 1000;
const STARTING_MS = 5000;
const TYPING_MS = 250;
const SEARCH_MIN = 2;
/** Auswahl über alle Konsolen hinweg; die übrigen Auswahlen sind Konsolen. */
const RECENT = "zuletzt";
const FAVORITES = "favoriten";
const MIXED_RATIO = 3 / 4;

const fail = (e: unknown) => console.error("[heimspiel] Konsolen", e);

function Detail({ rom, onBack }: { rom: Rom; onBack: () => void }) {
  const [found, setFound] = useState<{ info?: Info; seconds: number; loading: boolean }>({ seconds: 0, loading: true });
  const [starting, setStarting] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    const alive = { now: true };
    romInfo(rom).then(
      (x) => alive.now && setFound({ ...x, loading: false }),
      (e) => (fail(e), alive.now && setFound({ seconds: 0, loading: false })),
    );
    // Ob das Spiel noch läuft, meldet niemand.
    const timer = window.setInterval(() => tick((n) => n + 1), LOOK_MS);
    return () => {
      alive.now = false;
      window.clearInterval(timer);
    };
  }, [rom]);
  const start = async () => {
    setStarting(true);
    await launchRom(rom).catch(fail);
    window.setTimeout(() => setStarting(false), STARTING_MS);
  };
  const own = romApp(rom).own!;
  const minutes = Math.round(found.seconds / 60);
  const running = isRomRunning(rom);
  return (
    <Sheet
      name={rom.name}
      heroes={own.heroes}
      logos={own.logos}
      back="Konsolen"
      onBack={onBack}
      buttons={
        <>
          <button type="button" className="hs-s-button hs-s-main" disabled={starting} onClick={() => void start()}>
            {starting && !running ? "Startet …" : own.action}
          </button>
          <button type="button" className="hs-s-button" onClick={() => void setRomFavorite(rom, !rom.favorite).catch(fail)}>
            {rom.favorite ? "★ Favorit" : "☆ Favorit"}
          </button>
          <div className="hs-i-cells">
            <Cell title={shortConsoles().find((c) => c.id === rom.system)?.label ?? rom.system}>{own.status}</Cell>
            {minutes > 0 && <Cell title="Spielzeit">{playtime(minutes)}</Cell>}
          </div>
        </>
      }
    >
      <Facts info={found.info} loading={found.loading} />
    </Sheet>
  );
}

/** Spiele aller Konsolen zum Suchwort; `undefined`, solange gesucht wird. */
function useSearch(text: string): App[] | undefined {
  const [found, setFound] = useState<{ text: string; apps: App[] }>();
  useEffect(() => {
    if (text.length < SEARCH_MIN) return;
    const alive = { now: true };
    const done = (apps: App[]) => alive.now && setFound({ text, apps });
    const timer = window.setTimeout(
      () =>
        searchRoms(text).then(
          (x) => done(x.apps),
          (e) => (fail(e), done([])),
        ),
      TYPING_MS,
    );
    return () => {
      alive.now = false;
      window.clearTimeout(timer);
    };
  }, [text]);
  return found?.text === text ? found.apps : undefined;
}

export function Roms() {
  const { consoles, error, version, waiting } = useKonsolen();
  const [picked, setPicked] = useState<string>();
  const [text, setText] = useState("");
  const [open, setOpen] = useState<Rom>();
  useEffect(() => void loadConsoles(), []);

  const recent = useMemo(() => myRomApps("recent", true), [version]);
  const favorites = useMemo(() => myRomApps("favorites", false), [version]);
  const chosen = picked ?? (recent.length ? RECENT : consoles[0]?.id);
  const console_ = consoles.find((c) => c.id === chosen);
  useEffect(() => void (console_ && loadRoms(console_.id).catch(fail)), [console_?.id]);

  const wanted = text.trim();
  const searching = wanted.length >= SEARCH_MIN;
  const hits = useSearch(wanted);
  const listed = useMemo(() => {
    if (chosen === RECENT) return recent;
    if (chosen === FAVORITES) return favorites;
    return console_ && romApps(console_.id, "favorites");
  }, [chosen, version]);
  const apps = searching ? hits : listed;
  const mixed = searching || !console_;
  const names = shortConsoles();
  const nameOf = (id: string) => names.find((c) => c.id === id)?.label ?? id;
  const tiles = apps?.map((a): Tile => {
    const { rom, covers, note } = a.own!;
    return {
      key: `${rom!.system}/${rom!.path}`,
      name: a.display_name,
      below: [mixed && nameOf(rom!.system), note].filter(Boolean).join(" · "),
      badge: rom!.favorite && chosen !== FAVORITES ? "★" : undefined,
      covers,
      whole: mixed,
      onOpen: () => setOpen(rom),
    };
  });
  const own = [...(recent.length ? [{ id: RECENT, label: "Zuletzt gespielt" }] : []), ...(favorites.length ? [{ id: FAVORITES, label: "Favoriten" }] : [])];
  return (
    <>
      <Overview
        title="Konsolen"
        choices={[...own, ...names]}
        chosen={searching ? undefined : chosen}
        onChoose={(id) => (setText(""), setPicked(id))}
        text={text}
        onText={setText}
        tiles={waiting || (!tiles && !error) ? undefined : (tiles ?? [])}
        empty={searching ? "Nichts gefunden." : (error ?? "Hier ist noch nichts.")}
        ratio={mixed ? MIXED_RATIO : console_?.ratio}
      />
      {open && <Detail key={`${open.system}/${open.path}`} rom={open} onBack={() => setOpen(undefined)} />}
    </>
  );
}
