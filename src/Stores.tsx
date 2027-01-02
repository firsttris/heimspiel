// Der Reiter „Meine Stores“ im Steam-Fenster auf dem Desktop: die Spiele von Epic, GOG und Amazon, auch die noch nicht
// installierten. In Steams eigene Bibliothek kommen nur installierte; Hunderte leere Einträge wären dort nur im Weg.
import { useEffect, useMemo, useState } from "react";

import { Cell, ControllerCell } from "./Angaben";
import { sizeText } from "./details";
import { useInfo } from "./GamePage";
import { type Entry, SOURCE_NAMES, type Source, appidOf, cancelInstall, installGame, installOf, useFree, useLaufzeit } from "./laufzeit";
import { rank, words } from "./search";
import { Overview, Sheet, go } from "./Reiter";
import { Facts } from "./Spielinfo";

const STORES: Source[] = ["epic", "gog", "amazon"];

const ASSETS = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps";

function Detail({ entry, onBack }: { entry: Entry; onBack: () => void }) {
  const { install } = useLaufzeit();
  const { info, loading } = useInfo({ name: entry.name, entry });
  const free = useFree(entry.key);
  const appid = appidOf(entry);
  const { loads, busy, percent, label, error } = installOf(entry.key);

  // Fertig installiert: Ab jetzt hat das Spiel seine eigene Seite in Steam.
  useEffect(() => {
    if (appid) go(`/library/app/${appid}`);
  }, [appid]);

  const steam = info?.steamId;
  return (
    <Sheet
      name={entry.name}
      heroes={[...(steam ? [`${ASSETS}/${steam}/library_hero.jpg`] : []), ...(info?.hero ? [info.hero] : [])]}
      logos={steam ? [`${ASSETS}/${steam}/logo.png`] : []}
      back="Meine Stores"
      onBack={onBack}
      buttons={
        <>
          <button type="button" className="hs-s-button hs-s-main" disabled={busy} onClick={() => void installGame(entry)}>
            {label}
          </button>
          {loads && (
            <button type="button" className="hs-s-button" onClick={() => void cancelInstall()}>
              Abbrechen
            </button>
          )}
          {busy && (
            <div className="hs-s-bar">
              <i style={{ width: `${percent}%` }} />
            </div>
          )}
          <div className="hs-i-cells">
            <Cell title={SOURCE_NAMES[entry.source]}>{free > 0 ? `${sizeText(free)} frei` : "Nicht installiert"}</Cell>
            <ControllerCell info={info} />
          </div>
          {!busy && install?.state === "running" && <span className="hs-s-store">{install.name} wird gerade installiert</span>}
          {error !== undefined && <span className="hs-s-wrong">Installation fehlgeschlagen: {error}</span>}
        </>
      }
    >
      <Facts info={info} loading={loading} />
    </Sheet>
  );
}

const EMPTY = "Noch keine Spiele. Melde dich in Laufzeit bei Epic, GOG oder Amazon an, dann stehen sie hier.";

export function Stores() {
  const { entries, install, waiting } = useLaufzeit();
  const [store, setStore] = useState<Source | "all">("all");
  const [text, setText] = useState("");
  const [open, setOpen] = useState<string>();
  const all = useMemo(() => entries.filter((e) => e.source !== "local").sort((a, b) => a.name.localeCompare(b.name, "de")), [entries]);
  const wanted = words(text);
  const shown = all.filter((e) => (store === "all" || e.source === store) && (!wanted || rank(words(e.name), wanted) !== undefined));
  const entry = all.find((e) => e.key === open);
  const counts = STORES.map((id) => ({ id, count: all.filter((e) => e.source === id).length })).filter((s) => s.count);
  const badge = (e: Entry) => (install?.key === e.key && install.state === "running" ? `${install.percent} %` : e.gameId ? "Installiert" : undefined);
  return (
    <>
      <Overview
        title="Meine Stores"
        choices={all.length ? [{ id: "all", label: `Alle ${all.length}` }, ...counts.map(({ id, count }) => ({ id, label: `${SOURCE_NAMES[id]} ${count}` }))] : []}
        chosen={store}
        onChoose={setStore}
        text={text}
        onText={setText}
        empty={all.length ? "Nichts gefunden." : EMPTY}
        tiles={
          waiting && !all.length
            ? undefined
            : shown.map((e) => {
                const appid = appidOf(e);
                return { key: e.key, name: e.name, below: SOURCE_NAMES[e.source], badge: badge(e), covers: e.cover ? [e.cover] : [], onOpen: () => (appid ? go(`/library/app/${appid}`) : setOpen(e.key)) };
              })
        }
      />
      {entry && <Detail key={entry.key} entry={entry} onBack={() => setOpen(undefined)} />}
    </>
  );
}
