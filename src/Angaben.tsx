// Die Angaben neben dem Spielen-Knopf im Steam-Fenster. Bei eigenen Spielen lässt Steam sie weg; so sieht jede Seite gleich aus.
import type { ReactNode } from "react";

import { NAMEN } from "./anstrich-namen";
import type { Info } from "./info";
import { entryOf } from "./laufzeit";
import { type App, isShortcut } from "./steam";
import { GAMEPAD } from "./symbole";

declare const LocalizationManager: any;

export const CONTROLLER = /Controller/;
const CLOCK = "M18 3a15 15 0 1 0 0 30 15 15 0 0 0 0-30zm-1.500 6h3v8.400l5.600 3.300-1.500 2.600-7.100-4.200z";

/** Steams eigene Wörter, damit alles in derselben Sprache steht wie die Angaben daneben. */
const word = (token: string): string => LocalizationManager.LocalizeString(`#${token}`) ?? "";
const locale = (): string[] | undefined => LocalizationManager.GetPreferredLocales?.();

export function Cell({ icon, title, children }: { icon?: { box: string; path: string }; title: string; children: ReactNode }) {
  return (
    <div className={NAMEN.Zelle}>
      {icon && (
        <div className={`${NAMEN.ZelleBild} hs-i-sign`}>
          <svg viewBox={icon.box} aria-hidden="true">
            <path fill="currentColor" d={icon.path} />
          </svg>
        </div>
      )}
      <div className={NAMEN.ZelleText}>
        <div className={NAMEN.AngabeTitel}>{title}</div>
        <div className={NAMEN.Angabe}>{children}</div>
      </div>
    </div>
  );
}

export function ControllerCell({ info }: { info?: Info }) {
  // Ohne Shopseite wissen wir es nicht.
  if (!info?.steamId) return null;
  const kind = info.features.find((f) => CONTROLLER.test(f));
  const token = kind?.startsWith("Volle") ? "AppDetails_Feature_FullController" : "AppDetails_Feature_PartialController";
  return (
    <Cell icon={{ box: "0 64 640 384", path: GAMEPAD }} title={word("AppDetails_SectionTitle_Controller")}>
      {kind ? word(token) : "Keine Angabe"}
    </Cell>
  );
}

export function Cells({ app, info }: { app: App; info?: Info }) {
  const entry = isShortcut(app) ? entryOf(app.appid) : undefined;
  const last = Math.max(app.rt_last_time_played ?? 0, entry?.lastPlayed ?? 0);
  const hours = Math.max((app.minutes_playtime_forever ?? 0) / 60, (entry?.playtime ?? 0) / 3600);
  return (
    <>
      {entry && last > 0 && <Cell title={word("AppDetails_SectionTitle_LastPlayed")}>{new Date(last * 1000).toLocaleDateString(locale(), { dateStyle: "medium" })}</Cell>}
      {entry && hours > 0 && (
        <Cell icon={{ box: "0 0 36 36", path: CLOCK }} title={word("AppDetails_SectionTitle_PlayTime")}>
          {hours.toLocaleString(locale(), { style: "unit", unit: "hour", unitDisplay: "long", maximumFractionDigits: 1 })}
        </Cell>
      )}
      <ControllerCell info={info} />
    </>
  );
}
