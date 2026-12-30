import { GamepadButton, GamepadEvent, Navigation } from "@decky/ui";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Browse, step, useLayout } from "./Browse";
import { useFilme } from "./filme";
import { KIND_NAMES, Kinds, ORDER_NAMES, Order, isMine, nextKinds, openRows, ordersOf, rowApps, stremioPlace, useStremio } from "./stremio";

/** Für die Rückkehr von einem Titel. */
let memory: { row?: string; order?: Order; appid?: number } = {};

/** Alle Titel einer Reihe, etwa von Netflix: nach Jahren, nach Beliebtheit oder von A bis Z. */
export function StremioReihePage() {
  const [row, setRow] = useState(stremioPlace.row);
  if (memory.row !== row) memory = { row };
  const orders = ordersOf(row ?? "");
  const [order, setOrder] = useState<Order>(memory.order ?? orders[0]);
  const [kinds, setKinds] = useState<Kinds>(stremioPlace.rowKinds);
  const [layout, toggleLayout] = useLayout("filme");
  const { version } = useStremio();
  const films = useFilme();
  const apps = useMemo(() => (row ? rowApps(row, kinds, order) : []), [row, kinds, order, version, films.version]);
  const rows = row ? openRows(isMine(row)) : [];

  useEffect(() => {
    if (!row) Navigation.NavigateBack();
  }, []);
  const onPick = useCallback((appid: number) => void (memory.appid = appid), []);
  if (!row) return null;

  const show = (next: Order) => {
    memory.order = next;
    memory.appid = undefined;
    setOrder(next);
  };
  const next = orders[(orders.indexOf(order) + 1) % orders.length];
  const onButtonDown = (e: GamepadEvent) => {
    const button = e.detail?.button;
    if (button === GamepadButton.SELECT) {
      memory.appid = undefined;
      stremioPlace.rowKinds = nextKinds(kinds, !isMine(row));
      return setKinds(stremioPlace.rowKinds);
    }
    // Nach Beliebtheit gibt es nichts zum Springen; wer springen will, bekommt das Alphabet.
    if (button === GamepadButton.TRIGGER_LEFT || button === GamepadButton.TRIGGER_RIGHT) return show("name");
    const dir = button === GamepadButton.BUMPER_LEFT ? -1 : button === GamepadButton.BUMPER_RIGHT ? 1 : 0;
    if (!dir || rows.length < 2) return;
    const other = step(rows, row, dir);
    memory = { row: other };
    stremioPlace.row = other;
    setOrder(ordersOf(other)[0]);
    setRow(other);
  };

  return (
    <Browse
      apps={apps}
      gridKey={`${row}-${kinds}-${order}`}
      letters={order !== "popular"}
      layout={layout}
      onLayout={toggleLayout}
      start={memory.appid}
      onPick={onPick}
      onSort={orders.length > 1 ? () => show(next) : undefined}
      sortLabel={ORDER_NAMES[next]}
      onButtonDown={onButtonDown}
      hints={{ [GamepadButton.SELECT]: KIND_NAMES[nextKinds(kinds, !isMine(row))] }}
      stars={false}
      empty="Hier ist gerade nichts."
      tabs={
        <div className="hs-subs">
          {rows.length > 1 && <span className="hs-key">L1</span>}
          <b className="hs-place">{rows.find((r) => r.id === row)?.title}</b>
          {rows.length > 1 && <span className="hs-key">R1</span>}
          <span className="hs-hint">{`${KIND_NAMES[kinds]}  ·  ${ORDER_NAMES[order]}  ·  ${apps.length} Titel`}</span>
        </div>
      }
    />
  );
}
