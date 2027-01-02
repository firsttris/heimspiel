---
description: Favoriten, Merkliste und Spielstände der Oberfläche über einen gemeinsamen Ordner zwischen Geräten abgleichen.
---

# Mehrere Geräte

Mehrere Geräte halten sich über einen gemeinsamen Ordner gleich, etwa auf einem NAS. Auf jedem Gerät die Datei
`~/homebrew/settings/Heimspiel/abgleich.json` anlegen:

```json
{"folder": "/pfad/zum/ordner"}
```

Der Ordner muss schon da sein; ein Programm auf dem Server braucht es nicht. Ohne die Datei passiert nichts.

## Was abgeglichen wird { #was }

- Favoriten und Spielzeit der Konsolenspiele
- TV-Senderpakete, TV-Favoriten und zuletzt gesehene Sender
- Reihen, Merkliste und Sehstand der Mediathek
- Die Listen der Mediathek holt das Gerät, das zuerst merkt, dass sie zu alt sind; die anderen lesen sie aus dem Ordner

Die letzte Änderung gilt, auch beim Entfernen und auch, wenn ein Gerät lange aus war. Ist der Ordner nicht erreichbar,
sammelt das Gerät weiter und gleicht später ab. Jedes Gerät schreibt nur seine eigene Datei.

Filme und Serien aus Namarr und Stremio haben ihren Stand ohnehin beim jeweiligen Dienst.
