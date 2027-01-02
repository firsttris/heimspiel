# Hinweise für Coding-Agenten

Heimspiel: ein Decky-Plugin, das die Startseite des SteamOS Game Mode ersetzt (Spiele, Konsolen, Filme und Serien, Live-TV,
Radio, Mediathek, YouTube, dazu ein 3D-Regal). Was es kann, steht im [README](README.md).

## Aufbau

- `src/`: Oberfläche, TypeScript und React, läuft in Steam. `src/regal/` ist ein zweites Bündel mit Three.js, das erst beim
  Öffnen geladen wird. Steams interne Objekte (`src/steam.ts`) haben keine Typen und ändern sich mit Steam-Updates.
- `main.py`: das Backend in Decky (dessen Python, 3.11).
- `py/`: eigene Programme und Module, laufen mit dem Python des Geräts (`/usr/bin/python3`, meist mit `-I`), ohne
  installierte Pakete. `deploy.sh` und `release.yml` kopieren `py/*.py` nach `dist/`: Dort liegt alles flach
  nebeneinander, ein neues Modul braucht keinen Unterordner.
- `browser/`: Erweiterung für Brave (YouTube, Netflix, Prime), wird so kopiert, wie sie ist.
- `regal/`: gerechnete Modelle, Bilder und Schriften; woher, steht in [regal/QUELLEN.md](regal/QUELLEN.md). Erzeugt mit
  `tools/regal/` (Blender).
- `tests/` (Python), `tests/ts/` (Logik der Oberfläche), `tools/regal/pruefen.mjs` (Regal im Browser).
- Veröffentlichen: `bump.yml` setzt den Tag, `release.yml` baut `heimspiel.tar.gz`. Die Geräte holen es sich nachts selbst;
  `py/pflege.py` prüft Name und Inhalt. Wer daran etwas ändert, muss alte Fassungen weiter bedienen.

## Skills

In [`.agents/skills`](.agents/skills): `checks` (alle Prüfungen), `tdd-review` (Review, ein Befund braucht einen roten
Test), `fehler-eingrenzen` (Ursache über eine rote Prüfung finden), `doku-pruefen` (Markdown), `design-pruefen`
(Oberfläche), `sicherheit-pruefen` (Lücken mit Angriffstest belegen).

## Nie

- Ohne Auftrag auf Geräten etwas anfassen (`deploy.sh`, `tools/fernseher.sh`, SSH), veröffentlichen oder auf `main` pushen.
- Laufende Programme der Person beenden; `sudo` selbst ausführen.
- Private Angaben ins Repo: Adressen, Rechnernamen, Pfade unter `/home`, Konten, Zugangsdaten, Adressen von Streams.
- Fremde Cover, Plakate, Senderlogos, Spielbilder oder Fotos ins Repo.
- Einen Test überspringen, abschwächen oder löschen, um grün zu werden.

## Bei jeder Änderung

- Tests für das, was sich ändert; ein Bugfix beginnt mit einem fehlschlagenden Test.
- Prüfungen grün vor jedem Push (Skill `checks`), danach die CI ansehen.
- Starten und Beenden von Spielen, Emulatoren, Playern und Browser ist nur auf einem Gerät, über Steam gestartet,
  aussagekräftig geprüft. Ohne das sagen, dass es offen ist.
- Ändert sich, was man sieht oder bedient: README nachziehen.

## Gestaltung

Für den Fernseher aus ein paar Metern: große Schrift, wenig Text, alles mit Controller oder nur mit der Fernbedienung
erreichbar, der Fokus immer sichtbar, unten die Belegung der Tasten. Dunkel, ohne helles Design. Nichts darf beim schnellen
Blättern ruckeln. Die Oberfläche ist deutsch.

## Arbeitsweise

- Deutsch für Kommentare, Doku, Commits und Pull Requests, mit echten Umlauten.
- Funktional, keine Klassen. Lange Zeilen und knappe Bauweise sind gewollt; Neues über ~400 Zeilen je Datei oder ~80 je
  Funktion wird geteilt. Kommentare sagen, warum.
