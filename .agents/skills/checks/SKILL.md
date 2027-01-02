---
name: "checks"
description: "Alle Prüfungen von Heimspiel: Lint, Typprüfung, Bauen, Tests, Regal, Python. Vor jedem Push, nach jeder Änderung und um herauszufinden, welcher Befehl was prüft."
---

# Prüfungen

Einmal `npm ci`, dazu Bun (für `checks`) und `pip install -r requirements-dev.txt` (ruff, in einer venv).

```sh
npm run lint                                  # Biome und checks (Dateigröße, Importkreise, let)
ruff check main.py py tests                   # Lint für Python, formatiert nichts um
npm run typecheck
npm test                                      # Logik der Oberfläche (tests/ts), ohne Steam und Netz
python3 -m unittest discover -s tests         # Hintergrunddienst, ohne Gerät und Netz
npm run build && npm run regal                # 3D-Regal im unsichtbaren Browser
```

- `npm run regal` braucht Chrome; ein anderer Chromium über `CHROME=<Pfad>`. `RUNDEN=1` macht es kürzer (so läuft die CI),
  `BILDER=<Ordner>` legt Bilder ab. Nötig bei Änderungen unter `src/regal/`, `regal/`, `src/Regal.tsx`, `src/Vitrine.tsx`, `src/cases.ts`.
- `npx biome format --write <Dateien>` formatiert. Doppelte Leerzeichen gehören in JSX in `{"…"}`, sonst fasst der
  Formatierer sie zu einem zusammen. Vorschläge „unsafe“ einzeln beurteilen, nie `--unsafe` über alles.
- `npm run checks -- pr` zeigt, was ein Branch wachsen lässt (nur Hinweise). `.checks/` ist der Stand von früher: Neues
  kommt dort nicht dazu, außer eine Datei wird umbenannt; `checks <name> --clean` streicht, was behoben ist.
- Starten und Beenden von Spielen, Emulatoren, Browser und Player prüft kein Test hier verlässlich: Das sagt nur ein
  Gerät, auf dem über Steam gestartet wird (`./deploy.sh`). Dafür die Person fragen und nichts als geprüft melden, was
  nur am Rechner lief.

Die CI (`.github/workflows/test.yml`) führt dasselbe in drei Jobs aus; `release.yml` ruft sie vor dem Veröffentlichen auf.
