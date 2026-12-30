import { definePlugin, routerHook } from "@decky/api";
import { ButtonItem, PanelSection, PanelSectionRow, TextField, ToggleField, staticClasses } from "@decky/ui";
import { ReactNode, useEffect, useState } from "react";
import { FaHome } from "react-icons/fa";

import { ConsolePage, RomPage } from "./ConsolePage";
import { DetailPage } from "./Detail";
import { FilmPage } from "./FilmPage";
import { Home } from "./Home";
import { SearchPage } from "./SearchPage";
import { STORE_ROUTE, StorePage } from "./StoreDetail";
import { Fallback } from "./common";
import { FILM_ROUTE, setupFilms, startFilme, stopFilme } from "./filme";
import { CONSOLE_ROUTE, ROM_ROUTE, startKonsolen, stopKonsolen } from "./konsolen";
import { startLaufzeit, stopLaufzeit } from "./laufzeit";
import { musicOn, setMusicOn } from "./musik";
import { watchLaunchers } from "./steam";

const KEY = "heimspiel-aus";
type Patch = Parameters<typeof routerHook.addPatch>[1];

/** Tauscht den Inhalt einer Steam-Seite aus; der alte bleibt als Rückfall erhalten. */
const swap = (page: (original: ReactNode) => ReactNode): Patch => (props) => {
  const original = props.children as ReactNode;
  return { ...props, children: <Fallback fallback={original}>{page(original)}</Fallback>, component: undefined, render: undefined };
};
const PATCHES: [string, Patch][] = [
  ["/library/home", swap(() => <Home />)],
  ["/search", swap(() => <SearchPage />)],
  ["/library/app/:appid", swap((original) => <DetailPage original={original} />)],
];
const ROUTES = [[STORE_ROUTE, StorePage], [CONSOLE_ROUTE, ConsolePage], [ROM_ROUTE, RomPage], [FILM_ROUTE, FilmPage]] as const;
let active = false;
let unwatch: (() => void) | undefined;

function setActive(on: boolean) {
  if (on === active) return;
  active = on;
  unwatch?.();
  unwatch = on ? watchLaunchers() : undefined;
  for (const [path, patch] of PATCHES) on ? routerHook.addPatch(path, patch) : routerHook.removePatch(path, patch);
}

/** Adresse und Schlüssel von Namarr, für Filme und Serien. */
function Namarr() {
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [state, setState] = useState("");
  const [music, setMusic] = useState(musicOn);
  useEffect(() => {
    setupFilms(null, null).then((s) => (setUrl(s.url), setState(s.token ? "Schlüssel ist gespeichert" : "")), (e) => console.error("[heimspiel]", e));
  }, []);
  const save = () => setupFilms(url, token).then((s) => (setUrl(s.url), setToken(""), setState(s.url ? "Gespeichert" : "Ausgeschaltet")), (e) => setState(String(e)));
  return (
    <PanelSection title="Filme & Serien (Namarr)">
      <PanelSectionRow><TextField label="Adresse" value={url} onChange={(e) => setUrl(e.target.value)} /></PanelSectionRow>
      <PanelSectionRow><TextField label="API-Schlüssel" bIsPassword value={token} description={state} onChange={(e) => setToken(e.target.value)} /></PanelSectionRow>
      <PanelSectionRow><ButtonItem layout="below" onClick={() => void save()}>Speichern</ButtonItem></PanelSectionRow>
      <PanelSectionRow>
        <ToggleField label="Titelmusik" description="Leise, auf der Seite eines Films oder einer Serie" checked={music} onChange={(v) => (setMusicOn(v), setMusic(v))} />
      </PanelSectionRow>
    </PanelSection>
  );
}

function Panel() {
  const [on, setOn] = useState(!localStorage.getItem(KEY));
  return (
    <PanelSection>
      <PanelSectionRow>
        <ToggleField
          label="Heimspiel-Oberfläche"
          description="Aus: Steams normale Start- und Spieleseiten"
          checked={on}
          onChange={(v) => {
            if (v) localStorage.removeItem(KEY);
            else localStorage.setItem(KEY, "1");
            setActive(v);
            setOn(v);
          }}
        />
      </PanelSectionRow>
    </PanelSection>
  );
}

export default definePlugin(() => {
  setActive(!localStorage.getItem(KEY));
  for (const [path, Page] of ROUTES) routerHook.addRoute(path, () => <Page />, { exact: true });
  startLaufzeit();
  startKonsolen();
  startFilme();
  return {
    name: "Heimspiel",
    titleView: <div className={staticClasses.Title}>Heimspiel</div>,
    content: <><Panel /><Namarr /></>,
    icon: <FaHome />,
    onDismount() {
      stopLaufzeit();
      stopKonsolen();
      stopFilme();
      for (const [path] of ROUTES) routerHook.removeRoute(path);
      setActive(false);
    },
  };
});
