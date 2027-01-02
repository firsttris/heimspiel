---
name: "sicherheit-pruefen"
description: "Unabhängige Sicherheitsprüfung in Heimspiel: Befund nur mit Angriffstest, der fehlschlägt. Parallel zu tdd-review, wenn ein Pull Request Eingänge von außen, Rechte, Geheimnisse, neue Abhängigkeiten, Workflows oder das Selbst-Aktualisieren berührt; sonst auf Abruf als Audit."
---

# Sicherheit prüfen

Ein unabhängiger Prüfer sucht Lücken, die ein Angreifer ausnutzen kann, und meldet **nur, was ein Angriffstest beweist**: ein Test, der den Angriff ausführt und auf dem geprüften Stand fehlschlägt, weil der Angriff gelingt. Ein Verdacht ohne solchen Test zählt nicht. Für Ablauf, Fixes und Merge gilt Skill `tdd-review`; dieser Skill ergänzt nur, wo und wie nach Lücken gesucht wird. Nach [Speicherstadt/werkbank](https://github.com/Speicherstadt/werkbank), `skills/sicherheit-pruefen`.

## 0. Wann und wer?

- **Pull Request:** parallel zu `tdd-review`, wenn der Diff eines davon berührt: Daten von außen (Netzantworten, Senderlisten,
  Addons, der lokale Dienst mit seinen Adressen, der gemeinsame Abgleich-Ordner, fremde Webseiten in `browser/`), Dateipfade
  oder Befehle aus solchen Daten, Geheimnisse (API-Schlüssel, Anmeldungen), `py/pflege.py`, `einrichten.sh`, `deploy.sh`,
  neue Abhängigkeiten, `.github/workflows/`.
- **Audit:** Auf ausdrücklichen Wunsch für das ganze Projekt oder einen Bereich. Ablauf, Aufteilung und Bericht stehen in [references/audit.md](references/audit.md); die Schritte 1 bis 4 gelten je Teil. Issues und Fixes nur nach Freigabe der Person.
- **Unabhängig:** wie `tdd-review`, Schritt 0. Hat diese Session am Code mitgeschrieben, einen frischen Agenten oder Subagenten mit diesem Skill, Repo, PR-Nummer und Branch starten, ohne eigene Einschätzung. Er arbeitet in eigenem Worktree und eigener Testumgebung.

## 1. Angriffsfläche verstehen

Vor der Suche kurz festhalten, nur für das Ziel:

- **Eingänge:** Wo kommen Daten herein, die ein Fremder bestimmt (Sendername, Titel, Bildadresse, Antwort eines Addons)? Dazu zählen auch Dateinamen, Header, Inhalte von Issues und Pull Requests, Antworten fremder Dienste und Texte, die ein KI-Agent liest.
- **Vertrauensgrenzen:** andere Rechner im Heimnetz oder Seiten im Browser gegen den lokalen Dienst; Release gegen Gerät.
- **Werte:** Was wäre der Schaden? Anmeldungen und API-Schlüssel, Dateien des Geräts, Ausführen von Programmen, Schreibrechte aufs Repo (jedes Release landet auf den Geräten).
- **Schutz, der schon da ist:** Adressen nur auf 127.0.0.1, Prüfsummen, Escaping von React, Argumentlisten statt Shell. Eine Lücke ist dort, wo der Weg daran vorbeiführt.

## 2. Gezielt suchen

- Den Diff (`git diff origin/main...<branch>`) oder den Bereich entlang der Eingänge lesen: jeden Weg von einem Eingang zu einer gefährlichen Stelle verfolgen, auch in Funktionen außerhalb des Diffs.
- Die Muster je Art stehen in [references/checkliste.md](references/checkliste.md); für Workflows gilt der eigene Abschnitt dort.
- Auch prüfen, was der Diff **entfernt oder lockert**: eine gelöschte Prüfung, eine breitere Regel, ein neuer Standardwert, ein Test, der einen Schutz nicht mehr abdeckt.
- Neue Abhängigkeiten: Ist das Paket gepflegt und das, was es zu sein vorgibt (Name, Herausgeber)? Läuft beim Installieren ein Skript? Brauchte es das Paket überhaupt?
- Keine Funde aus Gewohnheit: Fehlende Header, Ratenbegrenzung oder Härtung ohne konkreten Weg zum Schaden sind keine Lücke, höchstens ein Vorschlag unter „Nicht belegt“.

## 3. Jeden Verdacht mit einem Angriffstest beweisen

- Je Verdacht ein Test, der den Angriff so ausführt, wie ein Angreifer es könnte, und das sichere Verhalten erwartet: Anfrage ohne oder mit fremder Sitzung wird abgelehnt, `../` bleibt im erlaubten Ordner, die Eingabe landet als Text und nicht als Code, das Geheimnis taucht in keiner Antwort und keinem Log auf.
- Wo möglich gegen die echte Schnittstelle (der Dienst auf einem eigenen Port), sonst die Funktion direkt.
- Der Test beschreibt den Angriff und das sichere Ergebnis, nicht die Umsetzung des Schutzes. Muster wie in `tests/hilfe.py`.
- **Nur ein Test, der auf dem geprüften Stand rot ist, ist ein Befund.** Bleibt er grün, ist der Verdacht widerlegt.
- Lässt sich ein Verdacht nicht automatisch testen (Workflow-Datei, Konfiguration der Infrastruktur), braucht er stattdessen den konkreten Angriffsweg Schritt für Schritt mit Datei und Zeile und, wo möglich, ein Beleg aus der Doku des Werkzeugs. Solche Befunde werden als **ohne Test belegt** gekennzeichnet.
- Nie gegen fremde oder produktive Systeme testen, nur gegen die eigene Testumgebung.

## 4. Varianten suchen

Für jeden Befund das Muster benennen (etwa „Handler liest `id` aus der URL und prüft den Besitzer nicht“) und im ganzen Repo nach derselben Stelle suchen, mit `git grep` oder dem Aufruf der betroffenen Funktion. Jede weitere Stelle bekommt ihren eigenen Test oder kommt in den Bericht, wenn sie außerhalb des Pull Requests liegt.

## 5. Melden und beheben

- Je Befund Titel, Schwere (**kritisch**: fremder Code läuft oder Geheimnisse offen ohne Zutun; **hoch**: braucht Zugang
  zum Heimnetz oder eine präparierte Quelle; **mittel**: braucht ungewöhnliche Umstände), Datei/Zeile, Angriffsweg in zwei
  Sätzen, Testname, rote Ausgabe; verworfene Verdachte in je einem Satz.
- Das Repo ist öffentlich: Eine schwere Lücke, die schon auf `main` liegt, nicht in Pull Request, Commit oder Issue
  beschreiben und weder Test noch Fix pushen. Der Person mit Test und Fix als Patch melden; behoben wird sie über ein
  Security Advisory.
- Alles andere nach `tdd-review`, Schritt 3, beheben. **Kritisch** und **hoch** blockieren den Merge.

## Abschlussbericht

PR oder Bereich, geprüfte Angriffsfläche, Befunde mit Schwere und Stand, Varianten außerhalb, was bewusst nicht geprüft wurde.
