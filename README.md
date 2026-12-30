# Heimspiel

Decky-Plugin für den SteamOS Game Mode: Die Bibliothek ist die Startseite, dazu eine eigene Spieleseite.

- `npm install && npm run build` baut nach `dist/`
- `./deploy.sh` spielt es auf die Steam Machine und lädt es neu
- Einmalig auf dem Gerät: `sudo bash einrichten.sh` (kopiert `main.py` und startet Decky neu)
- Spiele aus Laufzeit (Epic, GOG, Amazon) stehen im Reiter Laufzeit; eingerichtete kommen von selbst nach Steam
- Abschalten: Schnellmenü → Decky → Heimspiel

Der Umgang mit Steams internen Objekten ist angelehnt an
[decky-ps5-dashboard](https://github.com/kromossomom-debug/decky-ps5-dashboard) (MIT, © 2026 kromossomo).
