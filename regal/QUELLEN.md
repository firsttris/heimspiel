# Woher das Material des Regals kommt

- **Holz** (`holz*.webp`): „European Walnut Veneer 04“ von [Poly Haven](https://polyhaven.com), CC0
- **Putz** (`putz*.webp`): „Painted Plaster Wall“ von [Poly Haven](https://polyhaven.com), CC0
- **Folie** (`folie.webp`): „Fingerprints001“, „Scratches004“ und „SurfaceImperfections007“ von [ambientCG](https://ambientcg.com), CC0
- **Licht** (`licht.bin`, `licht.json`): mit Blender ausgerechnet, `blender -b -P tools/regal/licht.py -- 1500 regal`
- **Inneres der Hüllen** (`schale-*.webp`, `deckel-*.webp`, `klammer-*.webp`, `heft-*.webp`, `karte-*.webp`, `scheibe-glanz.webp`): selbst modelliert und mit Blender
  gerechnet, `blender -b -P tools/regal/schale.py -- 64 regal schale dvd` und so weiter
- **Konsolen** (`konsole-*.bin`): selbst modelliert und mit Blender gerechnet, `blender -b -P tools/regal/konsole.py -- regal snes` und so
  weiter. Die Schriftzüge der Hersteller liegen nicht bei, sie kommen auf dem Gerät aus dem Theme von ES-DE
- **Controller** (`controller-*.bin`): ebenso, `blender -b -P tools/regal/konsole.py -- regal controller/snes`, die von N64, GameCube, Dreamcast und PlayStation 1 bis 3 mit `0.0035` dahinter.
  Der Halter ist bei Controllern und Handhelds ein eigenes Teil und verschwindet, wenn das Gerät nach vorn kommt
- **Fotos der Konsolen** (`foto-*`): dieselben Modelle feiner gerechnet und beim Einlegen mit Blender durchgerechnet, erst
  `NETZ=n64.npz blender -b -P tools/regal/konsole.py -- /dev/null n64 0.002`, dann `blender -b -P tools/regal/konsolenfoto.py -- regal n64 n64.npz 1800 64`
- **Player und Rechner** (`geraet-*`): selbst modelliert, das Bild darauf mit Blender durchgerechnet, `blender -b -P tools/regal/geraet.py -- regal dvd 2000 160`
  und so weiter mit `bluray`, `uhd` und `pc`
- **Radio** (`radio-*.webp`): selbst modelliert und mit Blender in Ebenen gerechnet, mit Holz und Putz von oben. Erst `radio-schrift.py` (Beschriftung der Tasten),
  dann `blender -b -P tools/regal/radio.py -- <Ordner> 64 orte aus an tasten-aus tasten-an links-aus links-an knopf-aus knopf-an`, dann `radio-fertig.py <Ordner> regal`
- **Module** (`modul-*.bin`): ebenso, `blender -b -P tools/regal/konsole.py -- regal modul/n64`; auf dem Aufkleber erscheint das Cover vom Gerät
- **Schriften** (`schriften/`): Anton, Barlow Condensed, Bebas Neue, Cinzel, Fredoka, Montserrat, Orbitron, Oswald, Playfair Display, Press Start 2P, VT323
  und Special Elite, von [Google Fonts](https://fonts.google.com). Alle stehen unter der SIL Open Font License, Special Elite unter der Apache License 2.0
- **3D-Bibliothek**: [Three.js](https://threejs.org), MIT, wird beim Bauen eingebunden
