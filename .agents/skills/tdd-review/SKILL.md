---
name: "tdd-review"
description: "Unabhängiges Review eines Pull Requests in Heimspiel, das nur Fehler mit fehlschlagendem Test meldet und bis grüner CI behebt. Für jeden Pull Request mit Code vor dem Merge; Markdown prüft doku-pruefen, bei beidem parallel."
---

# TDD-Review

Ein unabhängiger Reviewer meldet **nur Fehler, die er mit einem fehlschlagenden Test beweisen kann**.
Nach [Speicherstadt/werkbank](https://github.com/Speicherstadt/werkbank), `skills/tdd-review`, ohne Board und Organisation.

## 0. Wer reviewt?

Nur Markdown geändert: stattdessen `doku-pruefen`. Unabhängig ist, wer den Code nicht geschrieben hat. Hat diese Session
daran gearbeitet, einen frischen Agenten starten und ihm nur PR-Nummer und Branch geben, keine eigene Einschätzung. Er
arbeitet in einem eigenen Worktree, nie im Checkout der Person.

## 1. Direkt reviewen

- `git fetch origin main <branch>`, `git diff origin/main...<branch>`, sofort lesen; vorher keine Testläufe.
- Gesucht: falsche Logik, Randfälle (leer, fehlt, Grenzwerte), Fehlerbehandlung, Wettläufe (Tasten kommen schneller,
  als gezeichnet wird), Regressionen, neue Logik ohne Test. Auch die Aufrufer der geänderten Funktionen ansehen.
- Besonders: Wege, die im Betrieb auf Geräten laufen (`py/pflege.py`, Updates, Sicherung, Abgleich, Dateien löschen),
  und die Verbote in AGENTS.md.
- Keine Anmerkungen zu Stil oder Geschmack. `biome-ignore` und abgeschaltete Regeln nicht ungeprüft glauben.

## 2. Jeden Verdacht beweisen

- Python: Test in `tests/` (Muster `tests/hilfe.py`). Logik der Oberfläche: `tests/ts/` (Muster `umgebung.mjs`).
  Regal: `tools/regal/pruefen.mjs`. Nur den neuen Test laufen lassen.
- Den erwarteten Wert unabhängig vom Code ermitteln.
- **Nur ein Test, der auf dem Stand des PR rot ist, ist ein Befund.** Sonst verwerfen.
- Gegenprobe bei ungetesteter Stelle, die schreibt, löscht oder entscheidet: Zeile probeweise verfälschen; bleiben die
  Tests grün, einen Test schreiben, der dabei rot wird. Probeänderung zurücksetzen.
- Was nur auf einem Gerät über Steam prüfbar ist (Starten, Beenden, Controller), als „nicht prüfbar“ nennen.

## 3. Melden und beheben

- Je Befund Datei/Zeile, Testname, rote Ausgabe, kurze Erklärung; verworfene Verdachte in je einem Satz.
- Je Befund: Test committen, kleinster Fix, Test grün. Bestehende Tests nie abschwächen, überspringen oder löschen.
- Dann die Prüfungen aus Skill `checks`, die die Änderung berühren, ein Push, CI abwarten.
- Runde 2 nur, wenn Runde 1 Code geändert hat, und nur für diese Fixes.

Mergen, veröffentlichen und Kommentare auf GitHub nur, wenn die Person es will. Abschluss: PR-Link, Befunde, Commits,
Stand der CI, was nicht geprüft werden konnte.
