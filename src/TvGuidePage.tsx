import { Focusable, GamepadButton, GamepadEvent, Navigation } from "@decky/ui";
import { CSSProperties, useEffect, useState } from "react";

import { Art, FOCUSED, Lines } from "./common";
import { CSS } from "./styles";
import { TV_ROUTE, TvGuide, hhmm, liveProgress, loadTvGuide, playChannel, tvPlace } from "./tv";

type Mode = "now" | "prime";

export function TvGuidePage() {
  const [guide, setGuide] = useState<TvGuide>();
  const [mode, setMode] = useState<Mode>("now");
  const [error, setError] = useState<string>();

  useEffect(() => {
    let alive = true;
    loadTvGuide().then((g) => alive && setGuide(g), (e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, []);

  const onButtonDown = (e: GamepadEvent) => {
    const b = e.detail?.button;
    if (b === GamepadButton.BUMPER_LEFT || b === GamepadButton.BUMPER_RIGHT) {
      setMode((m) => (m === "now" ? "prime" : "now"));
    }
  };

  const rows = guide?.rows ?? [];
  const queue = rows.map((r) => r.id);

  return (
    <div className="hs-root hs-detail">
      <style>{CSS}</style>
      <div className="hs-back">
        <div className="hs-full hs-tvbg" />
        <div className="hs-dshade" />
      </div>
      <Focusable className="hs-scroll" flow-children="column" onButtonDown={onButtonDown}>
        <div className="hs-dhead">
          <div className="hs-title">TV-Zeitschrift</div>
          <div className="hs-meta">{guide ? `${guide.scope}  ·  ${rows.length} Sender` : "Lade Programm …"}</div>
          <Focusable className="hs-subs" flow-children="row">
            <span className="hs-key">L1</span>
            <Focusable className={`hs-sub ${mode === "now" ? "hs-on" : ""}`} focusClassName={FOCUSED} noFocusRing onActivate={() => setMode("now")}>
              Jetzt & Danach
            </Focusable>
            <Focusable className={`hs-sub ${mode === "prime" ? "hs-on" : ""}`} focusClassName={FOCUSED} noFocusRing onActivate={() => setMode("prime")}>
              Heute 20:15
            </Focusable>
            <span className="hs-key">R1</span>
          </Focusable>
          {!guide && !error && <Lines />}
          {error && <div className="hs-error">{error}</div>}
        </div>
        <div className="hs-guide">
          {rows.map((r, i) => {
            const prog = mode === "now" ? r.now : r.prime;
            const pct = mode === "now" ? liveProgress(r.now) : undefined;
            return (
              <Focusable
                key={r.id}
                className="hs-panel hs-grow"
                style={{ "--hs-tile": r.color } as CSSProperties}
                focusClassName={FOCUSED}
                noFocusRing
                preferredFocus={i === 0}
                onActivate={() => void playChannel(r, queue)}
                onOKActionDescription="Einschalten"
                onSecondaryButton={() => {
                  tvPlace.id = r.id;
                  tvPlace.queue = queue;
                  Navigation.Navigate(TV_ROUTE);
                }}
                onSecondaryActionDescription="Senderdetails"
              >
                <div className="hs-gch">
                  <span className="hs-gnum">{r.num}</span>
                  <div className="hs-glogo">
                    <Art urls={r.logo ? [r.logo] : []} fallback={<span>{r.name.slice(0, 3)}</span>} />
                  </div>
                  <b>{r.name}</b>
                </div>
                <div className="hs-gprog">
                  {prog ? (
                    <>
                      <div className="hs-ghead">
                        <b>{prog.title}</b>
                        <span>{hhmm(prog.start)} – {hhmm(prog.stop)}</span>
                      </div>
                      {pct !== undefined && <div className="hs-bar"><i style={{ width: `${100 * pct}%` }} /></div>}
                      {mode === "now" && r.next && <small>Danach ({hhmm(r.next.start)}): {r.next.title}</small>}
                      {mode === "prime" && prog.desc && <small>{prog.desc}</small>}
                    </>
                  ) : (
                    <small>Kein Programm gemeldet</small>
                  )}
                </div>
              </Focusable>
            );
          })}
        </div>
      </Focusable>
    </div>
  );
}
