---
description: Filme und Serien aus Namarr und Stremio spielen, mit Weiterschauen, Untertiteln und Überspringen des Vorspanns.
---

# Filme und Serien

![Filme und Serien](bilder/filme.png)

Der Reiter **Filme & Serien** erscheint, sobald unter Decky → Heimspiel Namarr oder Stremio eingerichtet ist. Abgespielt
wird mit [mpv](https://flathub.org/apps/io.mpv.Mpv).

## Namarr { #namarr }

Adresse und API-Schlüssel von [Namarr](https://github.com/firsttris/namarr) eintragen. Gespielt wird die Datei selbst, ohne
Umwandeln. Wie weit etwas gesehen ist, merkt sich Namarr für alle Geräte (ab Namarr 0.8). X stellt „gesehen“ von Hand um.
Trailer spielt derselbe Player von YouTube. Hat Namarr Titelmusik, läuft sie leise auf der Seite, abschaltbar unter
Decky → Heimspiel.

![Die Staffeln einer Serie im Regal](bilder/serie-regal.png)

![Die Seite eines Films](bilder/film-detail.png)

## Stremio { #stremio }

Nach der Anmeldung stehen unter **Weiterschauen** auch neue Folgen und die eigene Liste, dazu **Filme entdecken** und
**Serien entdecken**: Neues bei allen Anbietern, je eine Reihe für die Listen der Addons und Beliebtes. X zeigt die ganze
Reihe, nach Jahren, Beliebtheit oder von A bis Z. Die Seite eines Titels hat **Quellen** (die beste ist vorgewählt, je
Folge mit Y) und **Bibliothek**.

Gespielt werden nur direkte HTTP-Quellen, die die eigenen Addons liefern, etwa über Real-Debrid. Was du darüber abspielen
darfst, richtet sich nach deinem Recht und den Bedingungen der Anbieter. Der Schaustand geht an Stremio zurück. Trailer,
Beschreibung, Bewertungen und Titelmusik kommen von Namarr, falls eingerichtet, sonst von Stremio.

## Weiterschauen { #weiterschauen }

Zeigt Angefangenes aus Namarr und Stremio zusammen, als Reihen oder als [Brett](regal.md#brett).

## Vorspann, Rückblick, nächste Folge { #vorspann }

Bei Serien steht während Vorspann und Rückblick ein Knopf da: A überspringt, B räumt ihn weg. Im Abspann kommt die nächste
Folge von allein, im selben Fenster und möglichst in derselben Fassung; B lässt den Abspann laufen. Nach drei Folgen ohne
Tastendruck geht es nur mit A weiter. Die Zeiten stehen in den Kapiteln der Datei oder kommen von Namarr, sonst von
[IntroDB](https://introdb.app) und [TheIntroDB](https://theintrodb.org), die dafür IMDb-Nummer, Staffel und Folge erfahren.

## Ton und Untertitel { #untertitel }

Untertitel gehen passend zum Ton von allein an: zu englischem Ton englische, zu deutschem nur für fremdsprachige Stellen.
Fehlen englische, holt sie Namarr; bei Stremio kommen sie aus den Addons, die zur Fassung passenden zuerst. Im
Untertitelmenü lassen sie sich wählen, verschieben und über OpenSubtitles in Namarr suchen. Was du selbst wählst oder
ausschaltest, gilt auch beim Weiterschauen.

Solange etwas läuft, bleiben Bildschirmschoner und Ruhezustand aus; bei Pause gelten sie wieder.
