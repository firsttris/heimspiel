import { GamepadButton, GamepadEvent, Navigation } from "@decky/ui";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Browse, useLayout } from "./Browse";
import { MediathekItem, favoriteShow, isFavoriteShow, loadShow, mediathekPlace, neighbour, showApps, showKey, useMediathek } from "./mediathek";
import type { Sort } from "./steam";

/** Für die Rückkehr aus einer Folge. */
let memory: { key?: string; sort: Sort; appid?: number } = { sort: "recent" };

/** Die Folgen einer Reihe aus der Mediathek, aufgebaut wie die Spiele einer Konsole. */
export function ReihePage() {
  const [show, setShow] = useState<MediathekItem | undefined>(mediathekPlace.show);
  const [error, setError] = useState<string>();
  const [layout, toggleLayout] = useLayout("mediathek");
  const { version } = useMediathek();
  const key = show && showKey(show);
  if (memory.key !== key) memory = { key, sort: "recent" };
  const [sort, setSort] = useState<Sort>(memory.sort);
  const apps = useMemo(() => show && showApps(show, sort), [key, sort, version]);

  useEffect(() => {
    if (!show) return Navigation.NavigateBack();
    let alive = true;
    mediathekPlace.show = show;
    setError(undefined);
    loadShow(show).catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [key]);

  const onPick = useCallback((appid: number) => void (memory.appid = appid), []);
  const favorite = !!show && isFavoriteShow(show);
  const toggleFavorite = useCallback(() => show && void favoriteShow(show, !favorite), [key, favorite]);
  if (!show) return null;
  const order = (next: Sort) => {
    memory.sort = next;
    memory.appid = undefined;
    setSort(next);
  };
  const onButtonDown = (e: GamepadEvent) => {
    const button = e.detail?.button;
    if (button === GamepadButton.SELECT) return order(sort === "name" ? "recent" : "name");
    // Bei „Neueste zuerst“ gibt es kein Alphabet; wer springen will, bekommt es.
    if (button === GamepadButton.TRIGGER_LEFT || button === GamepadButton.TRIGGER_RIGHT) return order("name");
    const dir = button === GamepadButton.BUMPER_LEFT ? -1 : button === GamepadButton.BUMPER_RIGHT ? 1 : 0;
    const next = dir && neighbour(show, dir);
    if (!next) return;
    setSort("recent");
    setShow(next);
  };
  const count = apps?.length ?? 0;

  return (
    <Browse
      apps={apps ?? []}
      gridKey={`${key}-${sort}`}
      letters={sort === "name"}
      layout={layout}
      onLayout={toggleLayout}
      start={memory.appid}
      onPick={onPick}
      onSort={toggleFavorite}
      sortLabel={favorite ? "Kein Favorit" : "Favorit"}
      onButtonDown={onButtonDown}
      hints={{ [GamepadButton.SELECT]: sort === "name" ? "Neueste zuerst" : "Von A bis Z" }}
      ratio={16 / 9}
      loading={!apps && !error}
      empty={error ?? "Hier ist gerade nichts."}
      tabs={
        <div className="hs-subs">
          <span className="hs-key">L1</span>
          <b className="hs-place">
            {favorite ? "★  " : ""}
            {show.topic}
          </b>
          <span className="hs-key">R1</span>
          <span className="hs-hint">{apps ? `${show.sender}  ·  ${count === 1 ? "1 Sendung" : `${count} Sendungen`}  ·  ${sort === "name" ? "Von A bis Z" : "Neueste zuerst"}` : ""}</span>
        </div>
      }
    />
  );
}
