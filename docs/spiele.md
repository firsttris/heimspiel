---
description: PC-Spiele aus Steam, Epic, GOG und Amazon und Konsolenspiele aus ES-DE in einer Oberfläche.
---

# Spiele und Konsolen

## Start { #start }

Unter **Zuletzt gespielt** stehen die letzten 30 Spiele von PC und Konsolen gemeinsam. Sind Filme eingerichtet, steht
daneben **Weiterschauen**. **Favoriten** mischt alle Spiele.

## PC-Spiele { #pc }

Die Auswahl: Installiert, Alle, Steam und je ein Eintrag für Epic, GOG und Amazon, falls dort Spiele liegen. Die drei
Stores und eigene Installationen kommen aus [Laufzeit](https://github.com/firsttris/laufzeit). Eingerichtete Spiele
tragen sich selbst in Steam ein (ohne Steam-Eintrag für Laufzeit nur Store-Spiele und solche auf einem Server).

Die Spieleseite zeigt Bilder, Beschreibung, Bewertungen und die Einstufung von [ProtonDB](https://www.protondb.com).
Kennt weder Steam noch der Store ein Spiel, kommen Beschreibung, Bilder und Trailer von derselben Fassung in ES-DE,
falls es dort eine gibt.

## Konsolen { #konsolen }

Heimspiel liest Listen, Bilder, Videos und Emulator-Einstellungen von [ES-DE](https://es-de.org) (Ordner `~/ES-DE`) und
ändert dort nichts. Gestartet wird mit demselben Emulator, den ES-DE nähme. Manche Einträge lassen sich nur aus ES-DE
selbst starten. Favoriten und Spielzeit merkt sich Heimspiel selbst.

Die Konsolen erscheinen als Karussell, [Vitrine](regal.md#vitrine) oder Raster, umschaltbar mit ☰. Die Symbole neben den
Reitern öffnen Laufzeit und ES-DE selbst.

### Vor jedem Start etwas ausführen { #vor-dem-start }

Liegt eine ausführbare Datei unter `~/.config/heimspiel/vor-dem-start`, läuft sie vor jedem Konsolenspiel, etwa um
Controller zuzuordnen. Nach 20 Sekunden geht es auch ohne sie weiter. Ihre Ausgabe steht in
`~/homebrew/data/Heimspiel/start.log`.

## Suche { #suche }

Die Lupe oben findet Spiele aus Steam, den Stores und allen Konsolen, dazu Filme und Serien. Am Ende geht es weiter in den
Steam-Shop.

## Während des Spielens { #im-spiel }

Steams Anzeige der Bilder je Sekunde ist in Spielen an und in Videos aus. Das Menü der Steam-Taste, Ein/Aus, Rückfragen,
Schnellmenü und Benachrichtigungen haben dasselbe Aussehen wie Heimspiel. Passt nach einem Steam-Update etwas nicht mehr,
erscheint Steams eigenes Menü. Solange etwas startet, läuft ein alter Röhrenfernseher mit passendem Ladebild.
