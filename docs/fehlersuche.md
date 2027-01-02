---
description: Wo Heimspiel protokolliert und was bei den häufigsten Störungen hilft.
---

# Fehlersuche

## Protokolle { #protokolle }

| Wo | Was |
|---|---|
| `~/homebrew/logs/Heimspiel/` | Plugin und Konsolendienst |
| `~/homebrew/data/Heimspiel/start.log` | letzter Start eines Konsolenspiels |
| `~/homebrew/data/Heimspiel/install.log` | Installation eines Store-Spiels |
| `journalctl -u plugin_loader` | Decky Loader |
| `journalctl --user -u heimspiel-pflege` | nächtliche Pflege |

## Häufige Fragen { #haeufig }

**Nach einem Steam-Update sieht etwas anders aus oder fehlt.** Heimspiel greift in Steams Oberfläche ein. Passt etwas nicht
mehr, erscheint an manchen Stellen Steams eigenes. Mit der nächsten Fassung oder notfalls mit dem Schalter
**Heimspiel-Oberfläche** aus geht es weiter.

**Der Reiter Filme & Serien, Radio oder die Streaming-Symbole fehlen.** Filme brauchen Namarr oder Stremio, Radio das Paket
**Radio (DE)**, die Symbole Brave als Flatpak.

**Im Reiter Konsolen steht „ES-DE wurde nicht gefunden“ oder „noch nicht eingerichtet“.** ES-DE muss einmal gestartet und
eingerichtet sein, die Einstellungen liegen in `~/ES-DE`. Liegt der Spieleordner auf einem Server, muss der an sein.

**Die Fernbedienung tut nichts.** Sie geht nur im Game Mode, nicht in Big Picture auf dem Desktop. Dort HDMI-CEC am Fernseher und in Steam (Einstellungen → Anzeige) einschalten. In Spielen bleibt
sie mit Absicht aus.

**Netflix oder Prime zeigt kein Video.** Beim ersten Mal lädt Brave das Widevine-Modul; ein paar Minuten warten und die App
neu öffnen.

**Das Gerät schläft beim Entwickeln mit dem Fernseher ein.** `tools/fernseher.sh aus`, siehe
[Entwicklung](entwicklung.md#fernseher).

Hilft das nicht, [melde den Fehler](https://github.com/firsttris/heimspiel/issues/new) mit dem passenden Protokoll, ohne
Adressen, Schlüssel und Namen.
