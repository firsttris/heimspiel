# Heimspiel

Decky-Plugin für den SteamOS Game Mode: Die Bibliothek ist die Startseite, dazu eine eigene Spieleseite.

- `npm install && npm run build` baut nach `dist/`
- `./deploy.sh` spielt es auf das Gerät und lädt es dort neu
- `python3 -m unittest discover -s tests` prüft den Hintergrunddienst, `npm test` die Logik der Oberfläche, beides ohne Gerät und ohne Netz
- `tools/fernseher.sh aus` schaltet den Fernseher aus und lässt das Gerät an, damit man in Ruhe weiterentwickeln kann; `an` macht beides rückgängig, `normal` nur die Einstellung, `stand` zeigt sie.
  Ohne das schläft das Gerät mit dem Fernseher ein. Es ist der HDMI-CEC-Schalter aus Steams Einstellungen; die Fernbedienung geht weiter
- Neues Gerät: Ordner dorthin kopieren, `sudo bash einrichten.sh` (installiert auch Decky, falls es fehlt), dann neu starten
- Oben steht, was es ist (Start, PC-Spiele, Konsolen, Filme & Serien, Live-TV, Radio, Mediathek), darunter die Auswahl daraus
- Start zeigt unter „Zuletzt gespielt“ die letzten 30 Spiele von PC und Konsolen gemeinsam, daneben „Weiterschauen“ für angefangene Filme und
  Serien. Auch Favoriten mischt alle Spiele
- Spiele aus Laufzeit (Epic, GOG, Amazon) stehen unter PC-Spiele, neben denen aus Steam; eingerichtete kommen von selbst nach Steam (ohne einen Steam-Eintrag für Laufzeit nur Store-Spiele und solche auf einem Server)
- Konsolenspiele aus [ES-DE](https://es-de.org) stehen im Reiter Konsolen: Heimspiel liest dessen Listen, Bilder, Videos und
  Emulator-Einstellungen nur und startet mit demselben Emulator. Favoriten und Spielzeit merkt es sich selbst
- Kennt weder Steam noch der Store ein Spiel, kommen Beschreibung, Bilder und Trailer von derselben Fassung in ES-DE, falls es dort eine gibt
- Eigene Vorbereitung vor jedem Konsolenspiel: ausführbare Datei `~/.config/heimspiel/vor-dem-start`
- Filme und Serien aus [Namarr](https://github.com/firsttris/namarr) stehen im gleichnamigen Reiter, sobald unter Decky → Heimspiel dessen
  Adresse und ein API-Schlüssel eingetragen sind. Gespielt wird die Datei selbst, ohne Umwandeln, mit
  [mpv](https://flathub.org/apps/io.mpv.Mpv) (`flatpak install --user flathub io.mpv.Mpv`). Wie weit etwas gesehen ist,
  merkt sich Namarr für alle Geräte (ab Namarr 0.8); X stellt „gesehen“ von Hand um. Trailer spielt derselbe Player von YouTube.
  Hat Namarr Titelmusik, läuft sie leise auf der Seite (abschaltbar unter Decky → Heimspiel)
- „Weiterschauen“ zeigt Angefangenes aus Namarr und Stremio zusammen. Wer sich unter Decky → Heimspiel bei Stremio anmeldet, findet dort
  auch neue Folgen und die eigene Liste, dazu „Filme entdecken“ und „Serien entdecken“:
  Neues bei allen Anbietern, je eine Reihe für die Listen der Addons (etwa Netflix, Apple TV+, Disney+) und Beliebtes. X zeigt die
  ganze Reihe, nach Jahren, Beliebtheit oder von A bis Z.
  Dieselbe Seite wie bei Namarr, dazu „Quellen“ (die beste ist vorgewählt, je Folge mit Y) und „Bibliothek“. Gespielt werden
  nur direkte HTTP-Quellen der Addons, etwa über Real-Debrid. Der Schaustand geht auch an Stremio zurück. Trailer, Beschreibung,
  Bewertungen und Titelmusik kommen von Namarr, falls eingerichtet, sonst von Stremio
- Im Film (Steuerkreuz oder linker Stick): A Pause, ◀▶ 10 Sekunden, L2/R2 eine Minute, L1/R1 Kapitel, X Tonspur, Y Untertitel wählen, verschieben und fehlende suchen (über OpenSubtitles in Namarr), B beenden
- Bei Serien aus Namarr und Stremio steht während Vorspann und Rückblick ein Knopf da: A überspringt sie, B räumt den Knopf weg. Im Abspann kommt die nächste Folge von allein, im selben Fenster und möglichst in derselben Fassung; B lässt den Abspann laufen.
  Nach drei Folgen ohne Tastendruck geht es nur noch mit A weiter. Die Zeiten stehen in den Kapiteln der Datei oder kommen von Namarr, sonst von [IntroDB](https://introdb.app) und [TheIntroDB](https://theintrodb.org), die dafür IMDb-Nummer, Staffel und Folge erfahren
- Untertitel gehen passend zum Ton von allein an: zu englischem Ton englische, zu deutschem nur für fremdsprachige Stellen. Fehlen englische, holt sie Namarr; bei Stremio kommen sie aus den Addons, die zur Fassung passenden zuerst. Was man selbst wählt oder ausschaltet, gilt auch beim Weiterschauen.
- Solange etwas läuft, bleiben Bildschirmschoner und Ruhezustand aus; bei Pause gelten sie wieder
- Raster oder Liste: Menütaste (☰). In der Liste stehen Trailer, Bewertungen und Beschreibung daneben
- Spiele, Filme und Serien auch als **Regal**: ein Schrank in 3D mit einer Hülle für jeden Titel, bei Filmen und Serien je nach Qualität der Datei DVD, Blu-ray oder Ultra HD, bei Spielen je Store in einer eigenen Farbe, bei Konsolen in ihrer echten Form (Klapphülle, CD-Hülle, Pappschachtel mit Modul zum Auspacken); beim Start wandert es in seine Konsole, die Scheibe eines PC-Spiels in einen Rechner, die eines Films in den passenden Player (Deckel und Schubladen gehen dafür auf), auf dem Rücken Jahr,
  Qualität und Bewertung. Die gewählte kommt heraus und dreht ihr Cover nach vorn; die Staffeln einer Serie stehen in einem eigenen Fach mit dem Cover nach vorn (bei vielen Staffeln mit dem Rücken), dahinter das Szenenbild. Filme und Spiele klappen gleich
  in der Hand auf, ohne Schnitt. Rechts liegt die Scheibe (bei Switch, DS und Vita die Spielkarte), links steckt das Heft mit den Folgen oder der Beschreibung, daneben stehen Bewertungen, Trailer und Bilder
  Material und Schriften: [regal/QUELLEN.md](regal/QUELLEN.md)
- **Zuletzt gespielt** und **Weiterschauen** auch als **Brett**: dasselbe Regal aus der Nähe, an der Rückwand hängt ein Bild aus dem gewählten Titel, Hoch und Runter wechselt zwischen Weiterschauen, Neue Folgen und Meine Liste
- Konsolen als Karussell, **Vitrine** (ein Schrank in 3D, jede Konsole als Modell, nach Hersteller sortiert, die gewählte steht im Strahler, mit A kommt sie nach vorn, mit nochmal A fährt die Kamera in ihr Spieleregal und mit B wieder heraus) oder Raster, ebenfalls über die Menütaste; Laufzeit und ES-DE selbst öffnen die Symbole neben den Reitern
- Live-TV zeigt das Programm als Zeitleiste: die gewählte Zeile groß mit Bildern, Art der Sendung in Farbe, bei Filmen die IMDb-Note (über IMDb und
  Cinemeta nachgeschlagen), Y springt auf 20:15. Im laufenden Sender stehen Sendung, Restzeit, was danach und was nebenan läuft; ▲▼ schaltet um, Y legt
  das Programm über die untere Bildhälfte. Sender, die sich selbst als abgeschaltet melden, fehlen
- Die Auswahl darunter trennt nach dem, was läuft: TV-Sender, Filme, Serien, Doku, Shows, Kinder, Musik, Sport, Nachrichten. Wohin ein Sender gehört,
  sagen sein Name und sein Programm. Welche Senderpakete geladen werden, steht unter Decky → Heimspiel; Radio, Welt-News, Musik und Plex sind anfangs aus
- **Radio** ist ein altes Röhrenradio im Regal: ◀ ▶ dreht den Zeiger über die Sender, ▲ ▼ drückt die Tasten (Favoriten, Pop, Rock, Dance, 80er, Schlager, Klassik, News, Kinder, Regional),
  A schaltet ein und aus. Daneben steht, welches Lied läuft, sofern der Sender es mitschickt; das Cover dazu kommt von Deezer. Es spielt, solange man auf der Seite ist. ☰ zeigt Kacheln
- **Fernbedienung des Fernsehers:** Über HDMI-CEC reichen Pfeile, Mitte und Zurück für alles; Play/Pause öffnet in den Menüs, was sonst auf X, Y und ☰ liegt. Unten stehen dann ihre Tasten, bis jemand
  wieder einen Controller nimmt. In Spielen bleibt sie aus. Am Fernseher muss CEC an sein (bei Samsung „Anynet+“)
- YouTube, Netflix und Prime Video öffnen die Symbole daneben, sobald [Brave](https://flathub.org/apps/com.brave.Browser) da ist
  (`flatpak install --user flathub com.brave.Browser`). Die Seiten laufen bildschirmfüllend in einem eigenen Profil und sind für
  Controller umgebaut: wandernder Rahmen, Bildschirmtastatur, Spulen mit ◀ ▶ und L2/R2, ▼ für die Steuerleiste, B zurück. YouTube
  geht ohne Anmeldung. Beim allerersten Mal lädt Brave für Netflix und Prime ein paar Minuten lang das Widevine-Modul nach; danach
  die App einmal neu öffnen. Prime liefert unter Linux nur SD
- YouTube hat eine eigene Leiste: Suche, Start, Abos, Live, Nachrichten, Trends, Verlauf, Später ansehen, Playlists. L1/R1 wechselt,
  X merkt ein Video für später. Rechts steht, wer schaut; dort wechselt man die Person oder meldet eine weitere an. Im Video gibt es
  eine eigene Steuerleiste mit Zeitleiste, Untertiteln und „Als Nächstes“, B führt zurück zur Liste
  Werbung, die im Video selbst steckt, wird übersprungen (Daten von [SponsorBlock](https://sponsor.ajay.app)); gleich danach holt ◀
  den Abschnitt zurück, in der Steuerleiste lässt es sich ausschalten. Welches Video läuft, erfährt der Dienst nicht
- L1/R1 wechseln überall den Bereich (Reiter oder Konsole), L2/R2 springen zum nächsten Buchstaben oder drehen das Karussell, die Ansicht-Taste wechselt die Auswahl unter den Reitern
- Suche (Lupe oben): findet Spiele aus Steam, Stores und allen Konsolen und dazu Filme und Serien, am Ende geht es weiter in den Steam-Shop
- Solange etwas startet, geht statt Steams Zeichen ein alter Röhrenfernseher an: mit Modul und Ladebalken, drehender Disc, PC-Start wie früher, DVD-Player oder Rauschen mit Sendernummer, je nachdem, was startet. YouTube, Netflix und Prime Video zeigen ihr Logo, bis die Seite bedienbar ist
- Das Menü der Steam-Taste (im Spiel und außerhalb), Ein/Aus, Rückfragen, Schnellmenü und Benachrichtigungen haben dasselbe Aussehen; passt nach einem Steam-Update etwas nicht mehr, erscheint Steams eigenes Menü
- **Mehrere Geräte** halten sich über einen gemeinsamen Ordner gleich, etwa auf einem NAS. Dafür auf jedem Gerät `~/homebrew/settings/Heimspiel/abgleich.json`
  mit `{"folder": "/pfad/zum/ordner"}` anlegen. Der Ordner muss schon da sein, ein Programm auf dem Server braucht es nicht:
  - Favoriten, Merkliste, TV-Auswahl, zuletzt Gespieltes und wie weit eine Sendung der Mediathek gesehen ist. Die letzte Änderung gilt, auch wenn ein Gerät lange aus war
  - Die Listen der Mediathek holt das Gerät, das zuerst merkt, dass sie zu alt sind; die anderen lesen sie fertig aus dem Ordner
- **Updates und Sicherung** laufen nachts von allein, oder nach dem nächsten Einschalten, falls das Gerät aus war; nie während eines Spiels oder Films
  und abschaltbar unter Decky → Heimspiel. Der Reihe nach:
  - Sicherung: führt `~/.config/heimspiel/sicherung` aus, falls es die Datei gibt. Dort steht, wohin gesichert wird, etwa ein `rsync` auf ein NAS.
    Von Heimspiel selbst gehören `~/homebrew/settings/Heimspiel` und die JSON-Dateien aus `~/homebrew/data/Heimspiel` dazu
  - mpv, Brave, RetroArch, Azahar, PPSSPP und Dolphin als Flatpak des Benutzers. Startet eine neue Fassung nicht mehr, kommt die alte zurück
    und die neue wird übersprungen (Dolphin lässt sich so nicht prüfen)
  - RPCS3, Cemu und Lichii aktualisiert [Imageladen](https://github.com/firsttris/imageladen); hier wird nur geprüft und notfalls zurückgestellt
  - Vergleich: führt `~/.config/heimspiel/vergleich` aus, falls es die Datei gibt. Sie prüft, ob das Gerät noch so eingerichtet ist wie gewünscht,
    schreibt jede Abweichung in eine Zeile und endet dann mit 3. Geändert wird dabei nichts
  - Heimspiel selbst aus den [Veröffentlichungen](https://github.com/firsttris/heimspiel/releases), sobald drei Minuten niemand eine Taste drückt.
    Lädt danach Oberfläche, Hintergrunddienst oder Startseite nicht, kommt die alte Fassung zurück

  Gemeldet wird nur, was jemanden braucht. Protokoll: `journalctl --user -u heimspiel-pflege`
- Neue Fassung veröffentlichen: `gh workflow run bump.yml -f bump=patch`
- Abschalten: Schnellmenü → Decky → Heimspiel

Der Umgang mit Steams internen Objekten ist angelehnt an
[decky-ps5-dashboard](https://github.com/kromossomom-debug/decky-ps5-dashboard) (MIT, © 2026 kromossomo).
