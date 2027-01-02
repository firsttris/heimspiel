import { Navigation, useParams } from "@decky/ui";
import { useEffect } from "react";

import { Btn } from "./common";
import { sizeText } from "./details";
import { GamePage, useInfo } from "./GamePage";
import { Entry, SOURCE_NAMES, appidOf, cancelInstall, installGame, installOf, useFree, useLaufzeit } from "./laufzeit";
import { CSS } from "./styles";

const ASSETS = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps";

/** Seite für ein Store-Spiel, das noch nicht installiert ist. */
function StoreDetail({ entry }: { entry: Entry }) {
  useLaufzeit();
  const { info, loading } = useInfo({ name: entry.name, entry });
  const free = useFree(entry.key);
  const { loads, busy, percent, label, error } = installOf(entry.key);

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
          {busy && (
            <div className="hs-bar hs-wide">
              <i style={{ width: `${percent}%` }} />
            </div>
          )}
          {error !== undefined && <div className="hs-error">Installation fehlgeschlagen: {error}</div>}
        </>
      }
      buttons={
        <>
          <Btn main first onActivate={() => void (busy || installGame(entry))}>
            <span className={busy ? "hs-pulse" : ""}>{label}</span>
          </Btn>
          {loads && <Btn onActivate={() => void cancelInstall()}>Abbrechen</Btn>}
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
