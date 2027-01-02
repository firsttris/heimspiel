import { useLayoutEffect, useRef } from "react";

import { FOCUSED } from "./common";
import type { Knopf } from "./Regal";

interface Props {
  row: Knopf[];
  chosen?: number;
  /** Der erste ist der wichtigste und behält immer seinen Text. */
  main: boolean;
  playing: boolean;
  onPick: (b: Knopf) => void;
}

/** Die Knöpfe neben der offenen Hülle, immer in einer Reihe: Wird es eng, zeigen alle außer dem ersten nur ihr Symbol. */
export function Knoepfe({ row, chosen, main, playing, onPick }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    const view = el?.ownerDocument.defaultView;
    if (!el || !view) return;
    const fit = () => {
      el.classList.remove("hs-tight");
      el.classList.toggle("hs-tight", el.scrollWidth > el.clientWidth + 1);
    };
    fit();
    // Der Kasten wird breiter und schmaler, wenn eine andere Hülle aufgeht; seine Breite hängt nicht an den Knöpfen.
    const watch = new (view as Window & typeof globalThis).ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [row.map((b) => b.label).join("|"), playing]);
  return (
    <div ref={box} className="hs-rbuttons">
      {row.map((b, i) => (
        <div key={i} className={`hs-btn ${i || !main ? "" : "hs-main"} ${b.icon ? "hs-iconic" : ""} ${i === chosen ? FOCUSED : ""}`} onClick={() => onPick(b)}>
          {b.icon && <b.icon />}
          {playing && !i && main ? <span className="hs-pulse">Startet …</span> : <span>{b.label}</span>}
        </div>
      ))}
    </div>
  );
}
