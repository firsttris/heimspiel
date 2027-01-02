import { Navigation, useParams } from "@decky/ui";
import { useEffect, useState } from "react";

import { Btn } from "./common";
import { sizeText } from "./details";
import { GamePage, useInfo } from "./GamePage";
import { Entry, SOURCE_NAMES, appidOf, cancelInstall, installGame, storeInfo, useLaufzeit } from "./laufzeit";
import { CSS } from "./styles";

const ASSETS = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps";

/** Seite für ein Store-Spiel, das noch nicht installiert ist. */
function StoreDetail({ entry }: { entry: Entry }) {
  const { install } = useLaufzeit();
  const { info, loading } = useInfo({ name: entry.name, entry });
  const [free, setFree] = useState(0);
  const mine = install?.key === entry.key ? install : undefined;
  const running = mine?.state === "running";
  // Fertig geladen, aber noch ohne Steam-Eintrag und Bilder.
  const finishing = mine?.state === "done" || (running && mine.percent === 100);

  useEffect(() => {
    let alive = true;
    storeInfo(entry.key).then(
      (x) => alive && setFree(x.free),
      (e) => console.error("[heimspiel]", e),
    );
    return () => {
      alive = false;
    };
  }, [entry.key]);

  let label = "Installieren";
  if (finishing) label = "Wird eingerichtet …";
  else if (running) label = mine.percent ? `Lädt ${mine.percent} %` : "Wird vorbereitet …";
  else if (mine?.state === "failed") label = "Nochmal versuchen";

  const steam = info?.steamId;
  return (
    <GamePage
      name={entry.name}
      heroes={steam ? [`${ASSETS}/${steam}/library_hero.jpg`] : []}
      logos={steam ? [`${ASSETS}/${steam}/logo.png`] : []}
      meta={`${SOURCE_NAMES[entry.source]}  ·  Nicht installiert${free ? `  ·  ${sizeText(free)} frei` : ""}`}
      info={info}
      loading={loading}
      status={
        <>
          {(running || finishing) && (
            <div className="hs-bar hs-wide">
              <i style={{ width: `${mine!.percent}%` }} />
            </div>
          )}
          {mine?.state === "failed" && <div className="hs-error">Installation fehlgeschlagen: {mine.error}</div>}
        </>
      }
      buttons={
        <>
          <Btn main first onActivate={() => void (finishing || installGame(entry))}>
            <span className={running || finishing ? "hs-pulse" : ""}>{label}</span>
          </Btn>
          {running && !finishing && <Btn onActivate={() => void cancelInstall()}>Abbrechen</Btn>}
        </>
      }
    />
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
  if (!entry || appid)
    return (
      <div className="hs-root">
        <style>{CSS}</style>
      </div>
    );
  return <StoreDetail key={entry.key} entry={entry} />;
}
