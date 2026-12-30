import { Focusable, Navigation, useParams } from "@decky/ui";
import { useEffect, useRef, useState } from "react";

import { Art, Btn, FOCUSED } from "./common";
import { sizeText } from "./details";
import { Entry, SOURCE_NAMES, StoreInfo, appidOf, cancelInstall, installGame, storeInfo, useLaufzeit } from "./laufzeit";
import { CSS } from "./styles";

/** Seite für ein Store-Spiel, das noch nicht installiert ist. */
function StoreDetail({ entry }: { entry: Entry }) {
  const { install } = useLaufzeit();
  const [info, setInfo] = useState<StoreInfo>();
  const [shot, setShot] = useState<string>();
  const root = useRef<HTMLDivElement>(null);
  const buttons = useRef<any>(null);
  const mine = install?.key === entry.key ? install : undefined;
  const running = mine?.state === "running";

  useEffect(() => {
    let alive = true;
    storeInfo(entry.key).then((x) => alive && setInfo(x), (e) => console.error("[heimspiel]", e));
    const timer = window.setTimeout(() => buttons.current?.TakeFocus?.(), 40);
    const observer = new MutationObserver(() => {
      const f = root.current?.querySelector<HTMLElement>(`.hs-shot.${FOCUSED}`);
      setShot(f?.dataset.full);
      f?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
    });
    if (root.current) observer.observe(root.current, { subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => {
      alive = false;
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [entry.key]);

  const text = info && info.text !== entry.name ? info.text : "";
  return (
    <div className={`hs-root hs-detail ${shot ? "hs-looking" : ""}`} ref={root}>
      <style>{CSS}</style>
      <div className="hs-back">
        {info && <div className="hs-full"><Art urls={[info.hero, entry.cover].filter((u): u is string => !!u)} /></div>}
        {shot && <div className="hs-full" key={shot}><Art urls={[shot]} /></div>}
        <div className="hs-dshade" />
      </div>
      <Focusable className="hs-dcontent" flow-children="column">
        <div className="hs-dhead">
          <div className="hs-title">{entry.name}</div>
          <div className="hs-meta">
            {`${SOURCE_NAMES[entry.source]}  ·  Nicht installiert`}
            {info ? `  ·  ${sizeText(info.free)} frei` : ""}
          </div>
          {text && <div className="hs-text">{text}</div>}
          {!!info?.tags.length && <div className="hs-chips">{info.tags.map((t) => <span key={t}>{t}</span>)}</div>}
          {running && <div className="hs-bar hs-wide"><i style={{ width: `${mine.percent}%` }} /></div>}
          {mine?.state === "failed" && <div className="hs-error">Installation fehlgeschlagen: {mine.error}</div>}
        </div>
        <Focusable className="hs-buttons" flow-children="row" {...({ navRef: buttons } as any)}>
          <Btn main first onActivate={() => void installGame(entry)}>
            <span className={running ? "hs-pulse" : ""}>{running ? `Lädt ${mine.percent} %` : mine?.state === "failed" ? "Nochmal versuchen" : "Installieren"}</span>
          </Btn>
          {running && <Btn onActivate={() => void cancelInstall()}>Abbrechen</Btn>}
        </Focusable>
        {!!info?.shots.length && (
          <Focusable className="hs-lower" flow-children="row">
            <Focusable className="hs-shots" flow-children="row">
              {info.shots.map((s) => (
                <Focusable key={s.full} className="hs-shot" focusClassName={FOCUSED} noFocusRing onActivate={() => {}} {...({ "data-full": s.full } as any)}>
                  <img src={s.small} draggable={false} />
                </Focusable>
              ))}
            </Focusable>
          </Focusable>
        )}
      </Focusable>
    </div>
  );
}

export const STORE_ROUTE = "/heimspiel/store/:key";

export function StorePage() {
  const { key } = useParams<{ key: string }>();
  const { entries } = useLaufzeit();
  const entry = entries.find((e) => e.key === decodeURIComponent(key));
  const appid = entry && appidOf(entry);
  // Fertig installiert: weiter zur richtigen Spieleseite, ohne diese hier im Verlauf zu lassen.
  useEffect(() => {
    if (!appid) return;
    Navigation.NavigateBack();
    window.setTimeout(() => Navigation.Navigate(`/library/app/${appid}`), 100);
  }, [appid]);
  if (!entry || appid) return <div className="hs-root"><style>{CSS}</style></div>;
  return <StoreDetail key={entry.key} entry={entry} />;
}
