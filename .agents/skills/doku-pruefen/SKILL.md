---
name: "doku-pruefen"
description: "Unabhängige Prüfung der Markdown-Dateien eines Pull Requests in Heimspiel (README, Doku, Skills, AGENTS.md, CLAUDE.md). Statt tdd-review, wenn nur Markdown geändert ist; bei Code und Markdown parallel dazu."
---

# Doku prüfen

Ein Befund braucht ein Zitat aus dem Diff und einen Beleg dagegen (Datei und Zeile, Quelle oder andere Stelle im Repo).
Wortwahl ist kein Befund. Nach [Speicherstadt/werkbank](https://github.com/Speicherstadt/werkbank), `skills/doku-pruefen`.

## 0. Wer prüft?

Wer nicht mitgeschrieben hat; sonst einen frischen Agenten mit PR-Nummer und Branch starten, ohne eigene Einschätzung.

## 1. Holen

`git fetch origin main <branch>`, `git diff origin/main...<branch> -- '*.md'`, die geänderten Abschnitte ganz lesen.

## 2. Stimmt es?

- Zu jeder Aussage die Stelle im Code: `git grep` nach Knopftext, Pfad, Einstellung, Standardwert. Tasten und Reiter
  stehen in `src/`, was im Hintergrund passiert in `main.py` und `py/`.
- Befehle, die nichts verändern, ausführen. Genannte Pfade, Skripte, Skills und Bilder müssen existieren.
- Bildschirmfotos ansehen: Zeigen sie, was daneben steht? Keine fremden Cover, Plakate oder Logos, nichts Privates.

## 3. Ist es kurz und steht es einmal?

Jeden neuen Satz probeweise streichen; fehlt nichts, ist er ein Befund (Ankündigungen, Zusammenfassungen, Füllwörter,
veraltende Zahlen). Dieselbe Regel steht an einem Ort, die anderen verweisen. Widersprechen sich zwei Stellen, ist die
falsche der Befund. Nicht streichen: Fakten, Befehle, Links, Lizenzangaben, Warnungen.

## 4. Skills, AGENTS.md, CLAUDE.md

Erlaubt ein Satz etwas, das AGENTS.md verbietet, ist das ein Befund. Ein neuer Skill steht in der Liste in AGENTS.md; seine
`description` sagt, wann er dran ist, ohne sich mit einer anderen zu überschneiden.

## 5. Melden und beheben

Je Befund Zitat, Beleg, was stattdessen gilt; selbst beheben, je Befund ein Commit. Eine Runde. Auf GitHub kommentieren und
mergen nur, wenn die Person es will.
