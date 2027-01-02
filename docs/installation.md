---
description: Heimspiel unter SteamOS oder Bazzite einrichten, mit Voraussetzungen, optionalen Programmen und Abschalten.
---

# Installation

## Was du brauchst

**Pflicht**

- Ein Gerät mit SteamOS oder Bazzite, mit Steam im Game Mode oder in Big Picture. Erprobt ist Heimspiel auf wenigen Geräten am
  Fernseher, Bazzite (KDE) auf zweien. Dort gibt es keinen echten Game Mode, und die
  [Fernbedienung des Fernsehers](bedienung.md#fernbedienung) geht nicht.
- [Decky Loader](https://decky.xyz). `einrichten.sh` installiert ihn, falls er fehlt.
- `sudo` für die einmalige Einrichtung. Unter SteamOS vergibst du vorher mit `passwd` ein Passwort.

**Freiwillig.** Fehlt eines davon, fehlt nur der zugehörige Teil.

| Programm oder Dienst | Wofür |
|---|---|
| [mpv](https://flathub.org/apps/io.mpv.Mpv) | Filme, Serien, Live-TV und Mediathek: `flatpak install --user flathub io.mpv.Mpv` (nur mit `--user`) |
| [Brave](https://flathub.org/apps/com.brave.Browser) | YouTube, Netflix, Prime Video: `flatpak install --user flathub com.brave.Browser` (auch systemweit) |
| [ES-DE](https://es-de.org) mit Emulatoren | Reiter **Konsolen** |
| [Laufzeit](https://github.com/firsttris/laufzeit) | Spiele von Epic, GOG, Amazon und aus eigenen Installationen |
| [Namarr](https://github.com/firsttris/namarr) | eigene Filme und Serien |
| Stremio-Konto | Kataloge, Bibliothek und Addons in **Filme & Serien** |
| [Imageladen](https://github.com/firsttris/imageladen) | Updates für RPCS3, Cemu und Lichii |

## Aus einer Veröffentlichung { #veroeffentlichung }

Auf dem Gerät, in einem Terminal im Desktop-Modus oder per SSH:

```bash
curl -fLO https://github.com/firsttris/heimspiel/releases/latest/download/heimspiel.tar.gz
mkdir heimspiel && tar -xzf heimspiel.tar.gz -C heimspiel
sudo bash heimspiel/einrichten.sh
```

Danach das Gerät neu starten. Spätere Fassungen holt sich Heimspiel selbst, siehe
[Updates und Sicherung](updates.md).

## Aus dem Quelltext { #quelltext }

Gebraucht werden Git und Node.js (die CI baut mit Node 26).

```bash
git clone https://github.com/firsttris/heimspiel && cd heimspiel
npm ci
npm run build
cp py/*.py dist/
```

Den Ordner auf das Gerät kopieren und dort `sudo bash einrichten.sh` ausführen, dann neu starten.
Wer weiterentwickelt, spielt spätere Stände ohne `sudo` mit `./deploy.sh` auf, siehe
[Entwicklung](entwicklung.md#aufs-geraet).

## Von einem Agenten { #agent }

Gib Claude Code oder einem anderen Coding-Agenten dieses Repository und SSH-Zugang zu deinem Gerät und sag:
„Richte Heimspiel auf meinem Gerät ein, nach der Installationsanleitung.“ Das Passwort für `sudo` gibst du selbst ein.

## Einstellen { #einstellen }

Alles Weitere steht im Schnellmenü unter **Decky → Heimspiel**:

- **Heimspiel-Oberfläche** an oder aus
- **Filme & Serien (Namarr):** Adresse und API-Schlüssel, Titelmusik
- **Live-TV (IPTV):** Senderpakete, eigene M3U- und XMLTV-Adresse
- **Stremio:** Anmeldung
- **Updates & Sicherung:** nächtliche Pflege an oder aus, jetzt ausführen

## Abschalten und entfernen { #entfernen }

Abschalten: **Decky → Heimspiel → Heimspiel-Oberfläche**. Dann gelten wieder Steams Start- und Spieleseiten.

Entfernen: das Plugin in Deckys Einstellungen deinstallieren und den nächtlichen Dienst abschalten:

```bash
systemctl --user disable --now heimspiel-pflege.timer
rm ~/.config/systemd/user/heimspiel-pflege.{service,timer}
```
