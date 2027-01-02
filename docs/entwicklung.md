---
description: Aufbau, Befehle, Tests und Aufspielen für alle, die an Heimspiel mitbauen.
---

# Entwicklung

## Aufbau { #aufbau }

| Teil | Inhalt |
|---|---|
| `src/` | Oberfläche in TypeScript und React (Decky-Plugin) |
| `src/regal/` | Regal, Vitrine und Radio mit Three.js, als eigene Datei gebaut und erst beim Öffnen geladen |
| `main.py`, `py/` | Hintergrunddienst, Player, Live-TV, Mediathek, Stremio, Pflege, Abgleich |
| `browser/` | Erweiterung für YouTube, Netflix und Prime Video in Brave |
| `regal/` | Material des Regals, Quellen in `regal/QUELLEN.md` |
| `tools/` | Prüfung des Regals, Blender-Skripte, Hilfen zum Entwickeln |
| `tests/` | Tests in Python und Node, ohne Gerät und ohne Netz |

## Befehle { #befehle }

```bash
npm ci
pip install -r requirements-dev.txt        # ruff, in einer venv
npm run typecheck                          # TypeScript prüfen
npm run build                              # nach dist/ bauen
npm run lint                               # Biome und Checks
npm test                                   # Logik der Oberfläche
ruff check main.py py tests                # Python prüfen
python3 -m unittest discover -s tests      # Hintergrunddienst
npm run checks -- pr                       # was ein Branch wachsen lässt (nur Hinweise)
python3 -m py_compile main.py py/*.py
npm run regal                              # gebautes Regal im unsichtbaren Browser prüfen
```

`npm run lint` und `npm run checks` brauchen Bun. Die CI führt das in drei Jobs aus (Bauen und Testen, Lint, Python).
`npm run regal` braucht Chrome oder einen Pfad in `CHROME`; `RUNDEN=1` macht es kürzer, `BILDER=<Ordner>` legt Bilder ab.

## Aufs Gerät { #aufs-geraet }

Einmal mit [`einrichten.sh`](installation.md#quelltext) einrichten. Danach legt `.deploy.env` das Ziel fest:

```bash
DECK=deck@mein-geraet
SSH_OPTS="-i ~/.ssh/mein_schluessel"
```

`./deploy.sh` baut, kopiert und lädt das Plugin neu; `./deploy.sh .deploy.env.zweit` nimmt ein anderes Gerät.

## Fernseher aus, Gerät an { #fernseher }

`tools/fernseher.sh aus` schaltet den Fernseher aus und lässt das Gerät wach; `an` macht beides rückgängig, `normal` nur die
Einstellung, `stand` zeigt sie. Es ist der HDMI-CEC-Schalter aus Steams Einstellungen; die Fernbedienung geht weiter.

## Mit Agenten { #agenten }

Die Regeln für Coding-Agenten stehen in [AGENTS.md](https://github.com/firsttris/heimspiel/blob/main/AGENTS.md). Unter
[`.agents/skills`](https://github.com/firsttris/heimspiel/tree/main/.agents/skills) liegen `checks`, `tdd-review`,
`fehler-eingrenzen`, `doku-pruefen`, `design-pruefen` und `sicherheit-pruefen`.

## Mitwirken { #mitwirken }

Fehler und Ideen als [Issue](https://github.com/firsttris/heimspiel/issues/new), Änderungen als Pull Request. Die CI prüft
Typen, Lint, Build, Regal, Python und Tests.

## Dank { #dank }

Der Umgang mit Steams internen Objekten ist angelehnt an
[decky-ps5-dashboard](https://github.com/kromossomom-debug/decky-ps5-dashboard) (MIT, © 2026 kromossomo).
