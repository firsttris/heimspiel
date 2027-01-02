---
description: Die nächtliche Pflege sichert, aktualisiert und prüft, mit den Haken sicherung und vergleich.
---

# Updates und Sicherung

Die Pflege läuft nachts gegen 4:40 Uhr als Benutzerdienst `heimspiel-pflege`, oder nach dem nächsten Einschalten, falls das
Gerät aus war; nie während eines Spiels oder Films. Sie ist anfangs an und unter Decky → Heimspiel abschaltbar, dort auch
**Jetzt ausführen**.

## Der Reihe nach { #ablauf }

1. **Sicherung:** führt `~/.config/heimspiel/sicherung` aus, falls die Datei da und ausführbar ist.
2. **Programme:** mpv, Brave, RetroArch, Azahar, PPSSPP und Dolphin als Flatpak des Benutzers. Startet eine neue Fassung
   nicht mehr, kommt die alte zurück und die neue wird übersprungen (Dolphin lässt sich so nicht prüfen).
3. **Emulatoren:** RPCS3, Cemu und Lichii aktualisiert [Imageladen](https://github.com/firsttris/imageladen); hier wird nur
   geprüft und notfalls zurückgestellt.
4. **Vergleich:** führt `~/.config/heimspiel/vergleich` aus, falls da.
5. **Heimspiel selbst** aus den [Veröffentlichungen](https://github.com/firsttris/heimspiel/releases), sobald drei Minuten
   niemand eine Taste drückt. Lädt danach Oberfläche, Hintergrunddienst oder Startseite nicht, kommt die alte Fassung zurück.

Gemeldet wird nur, was jemanden braucht. Protokoll:

```bash
journalctl --user -u heimspiel-pflege
```

## Der Haken `sicherung` { #sicherung }

Du bestimmst, wohin gesichert wird. Zu Heimspiel gehören `~/homebrew/settings/Heimspiel` und die JSON-Dateien aus
`~/homebrew/data/Heimspiel`. Ein Beispiel, Ziel anpassen:

```bash
#!/bin/sh
set -e
rsync -a ~/homebrew/settings/Heimspiel /pfad/zur/sicherung/einstellungen
rsync -a --include='*.json' --exclude='*' ~/homebrew/data/Heimspiel/ /pfad/zur/sicherung/daten/
```

Mit `chmod +x ~/.config/heimspiel/sicherung` ausführbar machen. Schlägt sie vier Tage lang fehl, meldet sich Heimspiel.

## Der Haken `vergleich` { #vergleich }

Ein Skript, das prüft, ob das Gerät noch so eingerichtet ist wie gewünscht. Es nennt jede Abweichung in einer eigenen Zeile
und endet dann mit **3**; ohne Abweichung mit 0. Jedes andere Ende zählt als Fehler des Skripts. Geändert wird dabei nichts.

Der Haken [`vor-dem-start`](spiele.md#vor-dem-start) läuft vor jedem Konsolenspiel und gehört nicht zur Pflege.

## Neue Fassung veröffentlichen { #veroeffentlichen }

```bash
gh workflow run bump.yml -f bump=patch
```
