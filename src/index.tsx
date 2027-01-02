import { definePlugin, routerHook } from "@decky/api";
import { ButtonItem, PanelSection, PanelSectionRow, TextField, ToggleField, staticClasses, Router } from "@decky/ui";
import { ReactNode, useEffect, useState } from "react";
import { FaHome } from "react-icons/fa";

import { ConsolePage, RomPage } from "./ConsolePage";
import { DetailPage } from "./Detail";
import { FilmPage } from "./FilmPage";
import { startFps, stopFps } from "./fps";
import { Home } from "./Home";
import { Vorhang, loadingScreen, startLaden } from "./Laden";
import { MediathekPage } from "./MediathekPage";
import { startMenue, stopMenue } from "./Menue";
import { Pflege, startPflege, stopPflege } from "./pflege";
import { ReihePage } from "./ReihePage";
import { SearchPage } from "./SearchPage";
import { STORE_ROUTE, StorePage } from "./StoreDetail";
import { StremioReihePage } from "./StremioReihePage";
import { TvPage } from "./TvPage";
import { Fallback } from "./common";
import { stopRegal } from "./Regal";
import { startFarben, stopFarben } from "./farben";
import { startFernbedienung, stopFernbedienung } from "./fernbedienung";
import { FILM_ROUTE, setupFilms, startFilme, stopFilme } from "./filme";
import { CONSOLE_ROUTE, ROM_ROUTE, startKonsolen, stopKonsolen } from "./konsolen";
import { startLaufzeit, stopLaufzeit } from "./laufzeit";
import { musicOn, setMusicOn } from "./musik";
import { SENDUNG_ROUTE, startRubriken, stopRubriken } from "./rubriken";
import { SendungPage } from "./SendungPage";
import { MEDIATHEK_ROUTE, REIHE_ROUTE, startMediathek, stopMediathek } from "./mediathek";
import { REIHE_STREMIO_ROUTE, STREMIO_ROUTE, setupStremio, startStremio, stopStremio } from "./stremio";
import { watchLaunchers } from "./steam";
import { TV_ROUTE, TvConfig, loadTv, setupTv, startTv, stopTv } from "./tv";
import { startApps, stopApps } from "./apps";
import { anstrichOn, setAnstrichOn, startAnstrich, stopAnstrich } from "./anstrich";

const KEY = "heimspiel-aus";
type Patch = Parameters<typeof routerHook.addPatch>[1];

/** Tauscht den Inhalt einer Steam-Seite aus; der alte bleibt als Rückfall erhalten. */
const swap =
  (page: (original: ReactNode) => ReactNode): Patch =>
  (props) => {
    const original = props.children as ReactNode;
    return { ...props, children: <Fallback fallback={original}>{page(original)}</Fallback>, component: undefined, render: undefined };
  };
const PATCHES: [string, Patch][] = [
  ["/library/home", swap(() => <Home />)],
  ["/search", swap(() => <SearchPage />)],
  ["/library/app/:appid", swap((original) => <DetailPage original={original} />)],
  ["/apprunning", (props) => ({ ...props, children: loadingScreen(props.children as ReactNode) })],
];
const CURTAIN = "HeimspielLadebild";
const StremioFilmPage = () => <FilmPage stremio />;
const ROUTES = [
  [STORE_ROUTE, StorePage],
  [CONSOLE_ROUTE, ConsolePage],
  [ROM_ROUTE, RomPage],
  [FILM_ROUTE, FilmPage],
  [STREMIO_ROUTE, StremioFilmPage],
  [REIHE_STREMIO_ROUTE, StremioReihePage],
  [TV_ROUTE, TvPage],
  [MEDIATHEK_ROUTE, MediathekPage],
  [REIHE_ROUTE, ReihePage],
  [SENDUNG_ROUTE, SendungPage],
] as const;
let active = false;
let unwatch: (() => void) | undefined;

function setActive(on: boolean) {
  if (on === active) return;
  active = on;
  unwatch?.();
  unwatch = on ? watchLaunchers() : undefined;
  if (on) {
    startMenue();
    startFarben();
    startAnstrich();
    startFernbedienung();
  } else {
    stopMenue();
    stopFarben();
    stopAnstrich();
    stopFernbedienung();
  }
  for (const [path, patch] of PATCHES) on ? routerHook.addPatch(path, patch) : routerHook.removePatch(path, patch);
}

/** Beim Neuladen des Plugins, etwa nach dem nächtlichen Update, bleibt die Seite der alten Fassung stehen, und die arbeitet nicht mehr. Also einmal weg und wieder hin. */
function reopen() {
  const main = Router.WindowStore?.GamepadUIMainWindowInstance as any;
  const history = main?.m_history;
  if (!history || !main.BrowserWindow?.document.querySelector(".hs-root")) return;
  const { pathname, search, state } = history.location;
  if (pathname.startsWith("/apprunning")) return;
  history.replace("/downloads");
  window.setTimeout(() => history.replace({ pathname, search, state }), 300);
}

/** Adresse und Schlüssel von Namarr, für Filme und Serien. */
function Namarr() {
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [state, setState] = useState("");
  const [music, setMusic] = useState(musicOn);
  useEffect(() => {
    setupFilms(null, null).then(
      (s) => (setUrl(s.url), setState(s.token ? "Schlüssel ist gespeichert" : "")),
      (e) => console.error("[heimspiel]", e),
    );
  }, []);
  const save = () =>
    setupFilms(url, token).then(
      (s) => (setUrl(s.url), setToken(""), setState(s.url ? "Gespeichert" : "Ausgeschaltet")),
      (e) => setState(String(e)),
    );
  return (
    <PanelSection title="Filme & Serien (Namarr)">
      <PanelSectionRow>
        <TextField label="Adresse" value={url} onChange={(e) => setUrl(e.target.value)} />
      </PanelSectionRow>
      <PanelSectionRow>
        <TextField label="API-Schlüssel" bIsPassword value={token} description={state} onChange={(e) => setToken(e.target.value)} />
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem layout="below" onClick={() => void save()}>
          Speichern
        </ButtonItem>
      </PanelSectionRow>
      <PanelSectionRow>
        <ToggleField label="Titelmusik" description="Leise, auf der Seite eines Films oder einer Serie" checked={music} onChange={(v) => (setMusicOn(v), setMusic(v))} />
      </PanelSectionRow>
    </PanelSection>
  );
}

/** Pakete und eigene M3U-/EPG-Adressen für Live-TV. */
function LiveTv() {
  const [cfg, setCfg] = useState<TvConfig>();
  const [customUrl, setCustomUrl] = useState("");
  const [customEpg, setCustomEpg] = useState("");
  const [state, setState] = useState("");
  useEffect(() => {
    setupTv(null, null, null).then(
      (c) => (setCfg(c), setCustomUrl(c.customUrl), setCustomEpg(c.customEpg)),
      (e) => console.error("[heimspiel]", e),
    );
  }, []);
  const toggle = (id: string, on: boolean) => {
    if (!cfg) return;
    const next = on ? [...new Set([...cfg.packs, id])] : cfg.packs.filter((p) => p !== id);
    setupTv(next, null, null).then(
      (c) => (setCfg(c), setState("Wird neu geladen …")),
      (e) => setState(String(e)),
    );
  };
  const saveUrls = () =>
    setupTv(null, customUrl, customEpg).then(
      (c) => (setCfg(c), setState("Gespeichert")),
      (e) => setState(String(e)),
    );
  const refresh = () => {
    setState("Listen & EPG werden aktualisiert …");
    void loadTv(true, true).then(() => setState("Aktualisiert"));
  };
  return (
    <PanelSection title="Live-TV (IPTV)">
      {cfg?.available.map((p) => (
        <PanelSectionRow key={p.id}>
          <ToggleField label={p.label} checked={cfg.packs.includes(p.id)} onChange={(v) => toggle(p.id, v)} />
        </PanelSectionRow>
      ))}
      <PanelSectionRow>
        <TextField label="Eigene M3U-URL" value={customUrl} onChange={(e) => setCustomUrl(e.target.value)} />
      </PanelSectionRow>
      <PanelSectionRow>
        <TextField label="Eigene EPG-URL (XMLTV)" value={customEpg} description={state} onChange={(e) => setCustomEpg(e.target.value)} />
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem layout="below" onClick={() => void saveUrls()}>
          Adressen speichern
        </ButtonItem>
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem layout="below" onClick={refresh}>
          Listen & EPG neu laden
        </ButtonItem>
      </PanelSectionRow>
    </PanelSection>
  );
}

/** Anmeldung bei Stremio für Bibliothek, Kataloge und Real-Debrid-Addons. */
function StremioSettings() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [connected, setConnected] = useState(false);
  const [state, setState] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setupStremio(null, null).then(
      (s) => (setConnected(s.set), setEmail(s.email), setState(s.set ? `Angemeldet · ${s.addons} Addons` : "")),
      (e) => console.error("[heimspiel]", e),
    );
  }, []);
  const login = () => {
    setBusy(true);
    setupStremio(email, password)
      .then(
        (s) => (setConnected(s.set), setEmail(s.email), setPassword(""), setState(`Angemeldet · ${s.addons} Addons`)),
        (e) => setState(e instanceof Error ? e.message : String(e)),
      )
      .finally(() => setBusy(false));
  };
  const refresh = () => {
    setBusy(true);
    setupStremio(null, null, false, true)
      .then(
        (s) => setState(`Aktualisiert · ${s.addons} Addons`),
        (e) => setState(e instanceof Error ? e.message : String(e)),
      )
      .finally(() => setBusy(false));
  };
  const logout = () => {
    setBusy(true);
    setupStremio(null, null, true)
      .then(
        () => (setConnected(false), setPassword(""), setState("Abgemeldet")),
        (e) => setState(e instanceof Error ? e.message : String(e)),
      )
      .finally(() => setBusy(false));
  };
  return (
    <PanelSection title="Stremio (Real-Debrid)">
      <PanelSectionRow>
        <TextField label="E-Mail" value={email} disabled={connected || busy} onChange={(e) => setEmail(e.target.value)} />
      </PanelSectionRow>
      {!connected && (
        <PanelSectionRow>
          <TextField label="Passwort" bIsPassword value={password} disabled={busy} description={state} onChange={(e) => setPassword(e.target.value)} />
        </PanelSectionRow>
      )}
      {!connected && (
        <PanelSectionRow>
          <ButtonItem layout="below" disabled={busy} onClick={() => void login()}>
            Anmelden
          </ButtonItem>
        </PanelSectionRow>
      )}
      {connected && (
        <PanelSectionRow>
          <ButtonItem layout="below" disabled={busy} description={state} onClick={() => void refresh()}>
            Addons neu laden
          </ButtonItem>
        </PanelSectionRow>
      )}
      {connected && (
        <PanelSectionRow>
          <ButtonItem layout="below" disabled={busy} onClick={() => void logout()}>
            Abmelden
          </ButtonItem>
        </PanelSectionRow>
      )}
    </PanelSection>
  );
}

function Panel() {
  const [on, setOn] = useState(!localStorage.getItem(KEY));
  const [desktop, setDesktop] = useState(anstrichOn);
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
      <PanelSectionRow>
        <ToggleField label="Steam-Fenster auf dem Desktop" description="In unserem Stil und ohne Community und Neuigkeiten" disabled={!on} checked={desktop} onChange={(v) => (setAnstrichOn(v), setDesktop(v))} />
      </PanelSectionRow>
    </PanelSection>
  );
}

export default definePlugin(() => {
  setActive(!localStorage.getItem(KEY));
  for (const [path, Page] of ROUTES) routerHook.addRoute(path, () => <Page />, { exact: true });
  routerHook.addGlobalComponent(CURTAIN, Vorhang);
  void startLaden();
  startLaufzeit();
  startKonsolen();
  startFilme();
  startTv();
  startMediathek();
  startRubriken();
  startStremio();
  startApps();
  startFps();
  startPflege();
  reopen();
  return {
    name: "Heimspiel",
    titleView: <div className={staticClasses.Title}>Heimspiel</div>,
    content: (
      <>
        <Panel />
        <Namarr />
        <LiveTv />
        <StremioSettings />
        <Pflege />
      </>
    ),
    icon: <FaHome />,
    onDismount() {
      stopLaufzeit();
      stopKonsolen();
      stopFilme();
      stopRegal();
      stopTv();
      stopMediathek();
      stopRubriken();
      stopStremio();
      stopApps();
      stopFps();
      stopPflege();
      routerHook.removeGlobalComponent(CURTAIN);
      for (const [path] of ROUTES) routerHook.removeRoute(path);
      setActive(false);
    },
  };
});
