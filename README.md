<div align="center">

<h1>Heimspiel</h1>

**Dein Wohnzimmer, eine Startseite.**

<img src="docs/bilder/start.png" alt="Startseite von Heimspiel mit den zuletzt gespielten Spielen und den Reitern Start, PC-Spiele, Konsolen, Filme, Live-TV, Radio und Mediathek" width="900">

Heimspiel ist ein Decky-Plugin, das unter SteamOS und Bazzite in Steams Game Mode oder Big Picture die Startseite ersetzt: PC-Spiele und Konsolen, Filme und
Serien, Live-TV, Radio und Mediathek an einem Ort, bedient mit Controller oder der Fernbedienung des Fernsehers. Ohne
News und Werbekacheln. Dazu ein Regal und eine Konsolen-Vitrine in 3D.

![Status: Beta](https://img.shields.io/badge/Status-Beta-orange)
[![CI](https://github.com/firsttris/heimspiel/actions/workflows/test.yml/badge.svg)](https://github.com/firsttris/heimspiel/actions/workflows/test.yml)
[![Release](https://img.shields.io/github/v/release/firsttris/heimspiel?logo=github&label=release)](https://github.com/firsttris/heimspiel/releases/latest)
[![Lizenz: GPL-3.0](https://img.shields.io/badge/Lizenz-GPL--3.0-blue)](LICENSE)
[![SteamOS | Bazzite: Decky Plugin](https://img.shields.io/badge/SteamOS%20%7C%20Bazzite-Decky%20Plugin-1a9fff?logo=steamdeck&logoColor=white)](https://decky.xyz)
[![Doku](https://img.shields.io/badge/Doku-firsttris.github.io%2Fheimspiel-ff6a1f?logo=astro&logoColor=white)](https://firsttris.github.io/heimspiel/)

[Warum?](#warum-heimspiel) •
[Funktionen](#funktionen) •
[Schnellstart](#schnellstart) •
[FAQ](#faq) •
[Dokumentation](https://firsttris.github.io/heimspiel/) •
[Entwicklung](#entwicklung)

🖼️ **[Rundgang in Bildern](https://firsttris.github.io/heimspiel/)**: Regal, Vitrine, Programm und Mediathek, ohne Installation

<sub>English: Heimspiel is a Decky Loader plugin that replaces the Steam home screen in Game Mode or Big Picture (SteamOS, Bazzite) with PC games, emulated consoles, films and series, live TV, radio and German public broadcaster media libraries, with a 3D shelf and console cabinet. The interface and the [documentation](https://firsttris.github.io/heimspiel/) are in German only.</sub>

</div>

**Agent richtet es ein:** Gib Claude Code oder einem anderen Coding-Agenten dieses Repository und SSH-Zugang zu deinem
Gerät und sag: „Richte Heimspiel auf meinem Gerät ein, nach der [Installationsanleitung](https://firsttris.github.io/heimspiel/installation.html).“

> [!WARNING]
> **Beta:** Ein kleines Projekt, unter SteamOS und Bazzite auf wenigen Geräten erprobt. Die Oberfläche gibt es nur auf Deutsch, sie setzt
> [Decky Loader](https://decky.xyz) voraus und greift in Steams Oberfläche ein: Ein Steam-Update kann etwas brechen.
> Abschalten geht jederzeit im Schnellmenü unter Decky → Heimspiel.

## Warum Heimspiel?

**Am Fernseher willst du spielen und schauen, nicht Neuigkeiten wegklicken.**

Der Game Mode von SteamOS ist für Steam-Spiele gemacht. Wer an derselben Maschine auch Konsolenspiele, die eigenen Filme
und das Fernsehen haben will, wechselt Programme und Oberflächen. Heimspiel bringt das auf eine Startseite, mit denselben
Tasten überall.

**Für wen?** Für alle, die ein Gerät mit SteamOS oder Bazzite am Fernseher stehen haben, auf Deutsch unterwegs sind und nichts dagegen
haben, ein junges Plugin auszuprobieren. Wer nur Steam-Spiele spielt, braucht es nicht.

- **Eine Oberfläche für alles**: Spiele, Konsolen, Filme, Live-TV, Radio und Mediathek als Reiter
- **Auch vom Sofa aus**: Controller oder die Fernbedienung des Fernsehers über HDMI-CEC
- **Baut auf dem auf, was du hast**: ES-DE, Laufzeit, Namarr und mpv; nichts davon ist Pflicht
- **Pflegt sich selbst**: nachts sichern, aktualisieren und prüfen, mit Rückweg, wenn eine neue Fassung nicht startet

## Funktionen

Kurz je Bereich; die Details stehen auf der verlinkten Seite der [Dokumentation](https://firsttris.github.io/heimspiel/).

| Bereich | Was Heimspiel kann |
|---|---|
| 🎮 [Spiele](https://firsttris.github.io/heimspiel/spiele.html) | Zuletzt Gespieltes und Favoriten über PC und Konsolen; Steam, Epic, GOG und Amazon (über [Laufzeit](https://github.com/firsttris/laufzeit)); eigene Spieleseite mit ProtonDB |
| 🕹️ [Konsolen](https://firsttris.github.io/heimspiel/spiele.html#konsolen) | Listen, Bilder und Emulatoren aus [ES-DE](https://es-de.org), nur gelesen; Karussell, Vitrine oder Raster; Favoriten und Spielzeit |
| 📚 [Regal und Vitrine](https://firsttris.github.io/heimspiel/regal.html) | Jeder Titel als Hülle in 3D, aufklappbar, mit Start-Animation; Konsolen als Modelle |
| 🎬 [Filme und Serien](https://firsttris.github.io/heimspiel/filme.html) | Aus [Namarr](https://github.com/firsttris/namarr) oder Stremio, Weiterschauen, Untertitel, Vorspann überspringen, nächste Folge |
| 📺 [Live-TV](https://firsttris.github.io/heimspiel/live-tv.html) | Öffentliche IPTV-Pakete und eigene M3U/XMLTV, Programm als Zeitleiste, Favoriten |
| 📻 [Radio](https://firsttris.github.io/heimspiel/live-tv.html#radio) | Ein Röhrenradio im Regal, Sender nach Stilrichtung, laufendes Lied |
| 🗂️ [Mediathek](https://firsttris.github.io/heimspiel/mediathek.html) | ARD, ZDF, ARTE, ORF, SRF und mehr in Rubriken, Suche, Merkliste, Sehstand |
| ▶️ [YouTube, Netflix, Prime](https://firsttris.github.io/heimspiel/streaming.html) | Seiten in Brave für Controller umgebaut; eingebettete Werbung per SponsorBlock überspringen |
| 🎛️ [Bedienung](https://firsttris.github.io/heimspiel/bedienung.html) | Controller und TV-Fernbedienung, Tasten auf jeder Seite gleich |
| 🔄 [Mehrere Geräte](https://firsttris.github.io/heimspiel/geraete.html) | Favoriten, Merkliste und Sehstand über einen gemeinsamen Ordner |
| 🌙 [Updates und Sicherung](https://firsttris.github.io/heimspiel/updates.html) | Nächtliche Pflege mit eigenen Haken für Sicherung und Vergleich |

Außerdem: [Suche](https://firsttris.github.io/heimspiel/spiele.html#suche) über Spiele, Konsolen und Filme bis in den
Steam-Shop, Raster oder Liste mit Trailern und Bewertungen, Ladebilder wie früher, Menüs der Steam-Taste, Schnellmenü und
Benachrichtigungen im selben Aussehen, [eigene Vorbereitung](https://firsttris.github.io/heimspiel/spiele.html#vor-dem-start)
vor jedem Konsolenspiel.

## Screenshots

<table>
  <tr>
    <td width="50%"><a href="docs/bilder/spiele-raster.png?raw=true"><img src="docs/bilder/spiele-raster.png" alt="Spiele als Raster mit Hochkant-Covern und Reitern darüber"></a><br><sub><b>Spiele</b>: als Raster</sub></td>
    <td width="50%"><a href="docs/bilder/spiele-liste.png?raw=true"><img src="docs/bilder/spiele-liste.png" alt="Spiele als Liste mit Beschreibung, Bewertung und Trailer daneben"></a><br><sub><b>Spiele</b>: als Liste mit Bewertungen</sub></td>
  </tr>
  <tr>
    <td><a href="docs/bilder/spiel-detail.png?raw=true"><img src="docs/bilder/spiel-detail.png" alt="Seite eines Spiels mit großem Bild, Knopf zum Spielen und Beschreibung"></a><br><sub><b>Spieleseite</b></sub></td>
    <td><a href="docs/bilder/suche.png?raw=true"><img src="docs/bilder/suche.png" alt="Suchergebnisse mit Treffern aus Spielen und Filmen"></a><br><sub><b>Suche</b>: über alles</sub></td>
  </tr>
  <tr>
    <td><a href="docs/bilder/regal.png?raw=true"><img src="docs/bilder/regal.png" alt="3D-Regal mit Hüllen, eine davon mit dem Cover nach vorn gezogen"></a><br><sub><b>Regal</b>: eine Hülle je Titel</sub></td>
    <td><a href="docs/bilder/regal-huelle.png?raw=true"><img src="docs/bilder/regal-huelle.png" alt="Aufgeklappte Hülle mit Scheibe rechts und Heft links"></a><br><sub><b>Aufgeklappt</b>: Scheibe und Heft</sub></td>
  </tr>
  <tr>
    <td><a href="docs/bilder/vitrine.png?raw=true"><img src="docs/bilder/vitrine.png" alt="Vitrine mit Konsolenmodellen in Fächern, eine im Strahler"></a><br><sub><b>Vitrine</b>: jede Konsole als Modell</sub></td>
    <td><a href="docs/bilder/konsole-karussell.png?raw=true"><img src="docs/bilder/konsole-karussell.png" alt="Konsolen als Karussell, die gewählte in der Mitte"></a><br><sub><b>Karussell</b> der Konsolen</sub></td>
  </tr>
  <tr>
    <td><a href="docs/bilder/konsole-spiel.png?raw=true"><img src="docs/bilder/konsole-spiel.png" alt="Modul wird beim Start in die Konsole eingelegt, daneben Titel und Knöpfe"></a><br><sub><b>Konsolenspiel</b>: Einlegen beim Start</sub></td>
    <td><a href="docs/bilder/filme.png?raw=true"><img src="docs/bilder/filme.png" alt="Filme und Serien mit den angefangenen Titeln"></a><br><sub><b>Filme und Serien</b></sub></td>
  </tr>
  <tr>
    <td><a href="docs/bilder/film-detail.png?raw=true"><img src="docs/bilder/film-detail.png" alt="Seite eines Films mit Hintergrundbild, Abspielen und Beschreibung"></a><br><sub><b>Filmseite</b></sub></td>
    <td><a href="docs/bilder/serie-regal.png?raw=true"><img src="docs/bilder/serie-regal.png" alt="Staffeln einer Serie im Regal mit den Folgen daneben"></a><br><sub><b>Serie</b> im Regal</sub></td>
  </tr>
  <tr>
    <td><a href="docs/bilder/live-tv.png?raw=true"><img src="docs/bilder/live-tv.png" alt="Live-TV mit Sendern als Kacheln und der Auswahl darunter"></a><br><sub><b>Live-TV</b></sub></td>
    <td><a href="docs/bilder/programm.png?raw=true"><img src="docs/bilder/programm.png" alt="Programmzeitleiste mit der gewählten Sendung groß"></a><br><sub><b>Programm</b>: als Zeitleiste</sub></td>
  </tr>
  <tr>
    <td><a href="docs/bilder/radio.png?raw=true"><img src="docs/bilder/radio.png" alt="Altes Röhrenradio mit Skala, Tasten und laufendem Lied"></a><br><sub><b>Radio</b></sub></td>
    <td><a href="docs/bilder/mediathek.png?raw=true"><img src="docs/bilder/mediathek.png" alt="Mediathek mit großer Bühne und Reihen darunter"></a><br><sub><b>Mediathek</b></sub></td>
  </tr>
  <tr>
    <td colspan="2"><a href="docs/bilder/steam-menue.png?raw=true"><img src="docs/bilder/steam-menue.png" alt="Menü der Steam-Taste im Aussehen von Heimspiel, in Schwarz und Orange"></a><br><sub><b>Steam-Menü</b> im selben Aussehen</sub></td>
  </tr>
</table>

<sub>Mit Beispieldaten.</sub>

## Heimspiel und die Alternativen

Stand Januar 2027, nach den jeweiligen READMEs. Mehrere davon ergänzen sich eher, als dass sie sich ersetzen.

| | Was es ist | Im Vergleich |
|---|---|---|
| Steam, Game Mode | Die Startseite, die SteamOS mitbringt | Ohne Plugin, mit vielen Sprachen und ohne Risiko bei Updates; dafür keine Bereiche für Konsolen, Fernsehen und Mediathek |
| [PS5 Dashboard](https://github.com/kromossomom-debug/decky-ps5-dashboard) | Decky-Plugin, das die Startseite im Stil der PS5 gestaltet, mit HowLongToBeat, in 14 Sprachen | Näher an Steams Spielen und mehrsprachig; Heimspiel setzt auf Konsolen und Fernsehen. Heimspiels Umgang mit Steam ist daran angelehnt |
| [Steam ROM Manager](https://github.com/SteamGridDB/steam-rom-manager) · [EmuDeck](https://www.emudeck.com) | Konsolenspiele als Einträge in Steam holen beziehungsweise Emulatoren einrichten | Die Spiele stehen in Steams Bibliothek; Heimspiel liest stattdessen ES-DE und legt keine Einträge je Spiel an. EmuDeck kann ES-DE einrichten |
| [Kodi](https://kodi.tv) | Freies Mediencenter für viele Systeme, in über 70 Sprachen | Das ausgereifte Mediencenter für Filme und Musik; kein Ersatz für die Startseite mit Spielen |

## Schnellstart

Du brauchst ein Gerät mit SteamOS oder Bazzite, mit Steam im Game Mode oder in Big Picture. [Decky Loader](https://decky.xyz)
installiert `einrichten.sh`, falls er fehlt. Unter SteamOS vorher einmal mit `passwd` ein Passwort für `sudo` vergeben.

Such dir den Weg aus, der zu dir passt:

- **Aus der Veröffentlichung**, ohne etwas zu bauen:

  ```bash
  curl -fLO https://github.com/firsttris/heimspiel/releases/latest/download/heimspiel.tar.gz
  mkdir heimspiel && tar -xzf heimspiel.tar.gz -C heimspiel
  sudo bash heimspiel/einrichten.sh
  ```

- **Aus dem Quelltext**, mit Git und Node.js:

  ```bash
  git clone https://github.com/firsttris/heimspiel && cd heimspiel
  npm ci && npm run build && cp py/*.py dist/
  ```

  Den Ordner auf das Gerät kopieren und dort `sudo bash einrichten.sh` ausführen.
- **Von einem Agenten:** siehe oben.

Danach das Gerät neu starten. Filme, Konsolen, YouTube und Co. erscheinen, sobald die jeweiligen Programme da sind:
[was wofür gebraucht wird](https://firsttris.github.io/heimspiel/installation.html#was-du-brauchst).

> [!IMPORTANT]
> Die nächtliche Pflege ist anfangs an: Sie installiert neue Veröffentlichungen von Heimspiel und Updates für mpv, Brave und
> Emulatoren selbst. Abschalten kannst du sie unter Decky → Heimspiel. Gesichert wird erst, wenn du den Haken
> [`sicherung`](https://firsttris.github.io/heimspiel/updates.html#sicherung) anlegst.

## FAQ

<details>
<summary><b>Was kostet Heimspiel?</b></summary>

Nichts. Heimspiel ist freie Software unter der [GPL-3.0](LICENSE); die Bedingungen stehen auch in [NOTICE](NOTICE).
</details>

<details>
<summary><b>Brauche ich Namarr, ES-DE oder Laufzeit?</b></summary>

Nein. Pflicht sind nur SteamOS oder Bazzite mit Steam und Decky Loader. Ohne Namarr und Stremio fehlt der Reiter Filme & Serien, ohne ES-DE bleiben
die Konsolen leer, ohne Laufzeit gibt es nur Steam-Spiele. Live-TV, Mediathek, Filme und Serien brauchen mpv, YouTube,
Netflix und Prime Video brauchen Brave.
</details>

<details>
<summary><b>Läuft es auf meinem Gerät?</b></summary>

Gedacht ist es für den Fernseher: unter SteamOS im Game Mode oder unter Bazzite in Steams Big Picture. Bazzite (KDE) ist auf
zwei Geräten erprobt; dort gibt es keinen echten Game Mode, und die Fernbedienung des Fernsehers geht nicht. Auf dem Steam
Deck in der Hand ist Heimspiel noch nicht erprobt. Brave darf für den Benutzer oder systemweit installiert sein, mpv nur
mit `--user`. Erfahrungen gern als [Issue](https://github.com/firsttris/heimspiel/issues/new).
</details>

<details>
<summary><b>Ändert Heimspiel meine Bibliothek oder ES-DE?</b></summary>

ES-DE liest es nur. In Steam legt es Einträge an, über die Programme gestartet werden (etwa Konsolenspiel, YouTube,
Netflix, Prime Video), und eingerichtete Laufzeit-Spiele. Abschalten stellt Steams Start- und Spieleseiten wieder her.
</details>

<details>
<summary><b>Woher kommen Sender und Mediathek?</b></summary>

Live-TV aus öffentlichen M3U-Listen, die du auch durch eigene ergänzen kannst; die Mediathek von den Sendern und aus
MediathekViewWeb. Was verfügbar ist, entscheiden die Anbieter. Netflix und Prime Video brauchen dein eigenes Abo.
</details>

<details>
<summary><b>Wohin gehen Daten?</b></summary>

Es gibt keinen eigenen Server und keine Nutzungsstatistik von Heimspiel. Je nach Funktion fragt es die beteiligten Dienste
ab, etwa Steam, ProtonDB, die Sender und Listen, Deezer (Radiocover), IMDb und Cinemeta (Noten), IntroDB und TheIntroDB
(Vorspann-Zeiten), SponsorBlock und GitHub (Updates).
</details>

## Dokumentation

Alles im Detail, mit Suche: **https://firsttris.github.io/heimspiel/**. Zum Einstieg
[Installation](https://firsttris.github.io/heimspiel/installation.html) und
[Bedienung](https://firsttris.github.io/heimspiel/bedienung.html), bei Problemen die
[Fehlersuche](https://firsttris.github.io/heimspiel/fehlersuche.html).

## Entwicklung

[![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![React](https://img.shields.io/badge/React-149eca?logo=react&logoColor=white)](https://react.dev)
[![Three.js](https://img.shields.io/badge/Three.js-000000?logo=threedotjs&logoColor=white)](https://threejs.org)
[![Python](https://img.shields.io/badge/Python-3776ab?logo=python&logoColor=white)](https://www.python.org)
[![Biome](https://img.shields.io/badge/Biome-60a5fa?logo=biome&logoColor=white)](https://biomejs.dev)
[![Rollup](https://img.shields.io/badge/Rollup-ec4a3f?logo=rollupdotjs&logoColor=white)](https://rollupjs.org)

```bash
npm ci                                     # für `lint` braucht es auch Bun
pip install -r requirements-dev.txt        # ruff, in einer venv
npm run typecheck
npm run build                              # nach dist/
npm run lint                               # Biome und Checks
npm test                                   # Logik der Oberfläche
ruff check main.py py tests                # Python prüfen
python3 -m unittest discover -s tests      # Hintergrunddienst
npm run regal                              # Regal im unsichtbaren Browser prüfen
./deploy.sh                                # aufs Gerät, Ziel in .deploy.env
```

Die Tests laufen ohne Gerät und ohne Netz. Die Regeln für Coding-Agenten stehen in [AGENTS.md](AGENTS.md), die Skills
(etwa `checks` und `tdd-review`) in [`.agents/skills`](.agents/skills). Aufbau, Aufspielen und Fernseher-Steuerung beschreibt
[Entwicklung](https://firsttris.github.io/heimspiel/entwicklung.html).

| Teil | Inhalt |
|---|---|
| `src` | Oberfläche (TypeScript, React) |
| `src/regal` | Regal, Vitrine und Radio mit Three.js |
| `main.py`, `py` | Hintergrunddienst, Player, Live-TV, Mediathek, Pflege, Abgleich |
| `browser` | Erweiterung für YouTube, Netflix und Prime Video |
| `regal` | Material, Herkunft in [regal/QUELLEN.md](regal/QUELLEN.md) |
| `tools`, `tests` | Blender-Skripte, Prüfungen, Tests |
| [`docs`](docs), [`website`](website) | Diese Dokumentation |

## Mitwirken

Fehler und Ideen gern als [Issue](https://github.com/firsttris/heimspiel/issues/new), Änderungen als Pull Request. Vor dem
Pull Request laufen die Befehle oben; dieselben prüft die CI. Wer Heimspiel auf einem anderen Gerät ausprobiert und
berichtet, hilft genauso.

---

<div align="center">

⭐ **Gefällt dir Heimspiel?** Ein [Stern auf GitHub](https://github.com/firsttris/heimspiel) hilft anderen, es zu finden.

🐛 [Fehler melden](https://github.com/firsttris/heimspiel/issues/new) &nbsp;·&nbsp; 💡 [Idee vorschlagen](https://github.com/firsttris/heimspiel/issues/new)

<sub>Lizenz: <a href="LICENSE">GPL-3.0</a> · © Tristan Teufel und Mitwirkende<br>
Wer eine veränderte Fassung weitergibt, muss ihren Quellcode unter der GPL anbieten.<br>
Der Umgang mit Steams internen Objekten ist angelehnt an <a href="https://github.com/kromossomom-debug/decky-ps5-dashboard">decky-ps5-dashboard</a> (MIT, © 2026 kromossomo)<br>
Steam, SteamOS, Steam Machine und Steam Deck sind Marken der Valve Corporation; Netflix, Prime Video, YouTube, Stremio, Epic Games, GOG, Amazon sowie die Namen von Konsolen und Herstellern sind Marken ihrer Inhaber. Heimspiel steht mit keinem von ihnen in Verbindung.</sub>

</div>
