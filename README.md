# Heimspiel

Decky-Plugin für den SteamOS Game Mode: Die Bibliothek ist die Startseite, dazu eine eigene Spieleseite.

- `npm install && npm run build` baut nach `dist/`
- `./deploy.sh` spielt es auf das Gerät und lädt es dort neu
- Neues Gerät: Ordner dorthin kopieren, `sudo bash einrichten.sh` (installiert auch Decky, falls es fehlt), dann neu starten
- Spiele aus Laufzeit (Epic, GOG, Amazon) stehen im Reiter Laufzeit; eingerichtete kommen von selbst nach Steam
- Konsolenspiele aus [ES-DE](https://es-de.org) stehen im Reiter Konsolen: Heimspiel liest dessen Listen, Bilder, Videos und
  Emulator-Einstellungen nur und startet mit demselben Emulator. Favoriten und Spielzeit merkt es sich selbst
- Eigene Vorbereitung vor jedem Konsolenspiel: ausführbare Datei `~/.config/heimspiel/vor-dem-start`
- Raster oder Liste: Menütaste (☰). In der Liste stehen Trailer, Bewertungen und Beschreibung daneben
- Konsolen als Karussell oder Raster, ebenfalls über die Menütaste; Laufzeit und ES-DE selbst öffnen die zwei Symbole neben den Reitern
- L1/R1 wechseln überall den Bereich (Reiter oder Konsole), L2/R2 springen zum nächsten Buchstaben oder drehen das Karussell, die Ansicht-Taste wechselt im Reiter Laufzeit den Store
- Abschalten: Schnellmenü → Decky → Heimspiel

Der Umgang mit Steams internen Objekten ist angelehnt an
[decky-ps5-dashboard](https://github.com/kromossomom-debug/decky-ps5-dashboard) (MIT, © 2026 kromossomo).
