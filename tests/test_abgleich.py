"""Mehrere Geräte über einen gemeinsamen Ordner, hier nachgestellt mit eigener Uhr je Gerät."""
import os
import time
import unittest
from unittest import mock

from hilfe import Fall

import abgleich
from ablage import read, write
from mediathek import Mediathek

NOW = 1_800_000_000.0
MINUTE, HOUR, DAY = 60, 3600, 86400


class Geraet:
    """Ein Gerät mit eigenen Ordnern; `ahead`: so viel geht seine Uhr vor."""

    def __init__(self, test: "Abgleichen", name: str, ahead: float = 0):
        self.test, self.name, self.ahead = test, name, ahead
        self.runtime, self.settings = test.at(name, "data", ""), test.at(name, "settings", "")
        write(os.path.join(self.settings, "abgleich.json"), {"folder": test.shared})
        self.boot()

    def boot(self):
        self.sync = abgleich.Abgleich(self.runtime, self.settings, Mediathek(self.test.folder, self.runtime, self.settings), self.name)

    def path(self, file: str) -> str:
        return os.path.join(self.settings, file)

    def change(self, file: str, value, at: float):
        """Heimspiel selbst schreibt eine Einstellung."""
        write(self.path(file), value)
        os.utime(self.path(file), (at + self.ahead, at + self.ahead))

    def run(self, at: float):
        with mock.patch.object(time, "time", lambda: at + self.ahead):
            self.sync.run_once()

    def read(self, file: str):
        return read(self.path(file), None)


class Abgleichen(Fall):
    def setUp(self):
        super().setUp()
        self.shared = self.at("nas", "")
        self.a, self.b = Geraet(self, "a"), Geraet(self, "b")

    def same_start(self, file: str, value):
        self.a.change(file, value, NOW)
        for device in (self.a, self.b, self.a):
            device.run(NOW + 1)
        self.assertEqual(self.b.read(file), value)

    def test_hinzufuegen_und_entfernen_reisen_mit(self):
        self.same_start("tv-favoriten.json", ["eins", "zwei"])
        self.b.change("tv-favoriten.json", ["zwei"], NOW + 60)
        self.b.run(NOW + 61)
        self.a.run(NOW + 62)
        self.assertEqual(self.a.read("tv-favoriten.json"), ["zwei"])

    def test_gescheitertes_speichern_loescht_nichts_auf_den_anderen(self):
        """Ist die Platte von A voll, darf das, was B neu gemerkt hat, nicht überall verschwinden."""
        self.same_start("konsolen-favoriten.json", {"snes/a": True})
        self.b.change("konsolen-favoriten.json", {"snes/a": True, "snes/neu": True}, NOW + 60)
        self.b.run(NOW + 61)

        def full(path, *args):
            if path == self.a.path("konsolen-favoriten.json"):
                raise OSError(28, "No space left on device")
            return write(path, *args)

        with mock.patch.object(abgleich, "write", full):
            for n in range(3):
                try:
                    self.a.run(NOW + 90 + 30 * n)
                except OSError:
                    pass
        self.b.run(NOW + 200)
        self.assertEqual(self.b.read("konsolen-favoriten.json"), {"snes/a": True, "snes/neu": True})
        # Ist wieder Platz, kommt es auch auf A an.
        self.a.run(NOW + 230)
        self.assertEqual(self.a.read("konsolen-favoriten.json"), {"snes/a": True, "snes/neu": True})

    def test_aenderung_kurz_vor_dem_ausschalten_ist_nicht_die_neueste(self):
        """A ändert etwas und geht sofort aus. Was B Tage später einstellt, darf beim Einschalten von A nicht zurückspringen."""
        self.same_start("tv.json", {"packs": ["dach"]})
        self.a.change("tv.json", {"packs": ["dach", "radio"]}, NOW + 60)
        self.b.change("tv.json", {"packs": ["dach", "news"]}, NOW + 2 * DAY)
        self.b.run(NOW + 2 * DAY + 1)
        self.a.boot()
        self.a.run(NOW + 3 * DAY)
        self.b.run(NOW + 3 * DAY + 30)
        self.assertEqual(self.b.read("tv.json"), {"packs": ["dach", "news"]})
        self.assertEqual(self.a.read("tv.json"), {"packs": ["dach", "news"]})

    def test_vorgehende_uhr_nimmt_aenderungen_nicht_zurueck(self):
        """Geht die Uhr von A fünf Minuten vor, gilt trotzdem, was B danach ändert."""
        self.a.ahead = 5 * MINUTE
        self.same_start("konsolen-favoriten.json", {"snes/a": True})
        self.b.change("konsolen-favoriten.json", {"snes/a": False}, NOW + 60)
        for device, at in ((self.b, 61), (self.a, 70), (self.b, 91)):
            device.run(NOW + at)
        self.assertEqual(self.b.read("konsolen-favoriten.json"), {"snes/a": False})
        self.assertEqual(self.a.read("konsolen-favoriten.json"), {"snes/a": False})

    def test_kaputter_eintrag_haelt_die_uebrigen_nicht_auf(self):
        """Ein unlesbarer Eintrag in einer Liste: Alles andere gleicht sich weiter ab."""
        self.same_start("konsolen-favoriten.json", {"snes/a": True})
        self.a.change("mediathek-merkliste.json", [{"ohne": "Kennung"}], NOW + 50)
        self.b.change("konsolen-favoriten.json", {"snes/a": True, "snes/neu": True}, NOW + 60)
        self.b.run(NOW + 61)
        try:
            self.a.run(NOW + 90)
        except KeyError:
            pass
        self.assertIn("snes/neu", self.a.read("konsolen-favoriten.json"))

    def test_kaputte_datei_kommt_zurueck(self):
        self.same_start("konsolen-favoriten.json", {"snes/a": True})
        with open(self.a.path("konsolen-favoriten.json"), "w"):
            pass
        self.a.boot()
        self.a.run(NOW + 60)
        self.assertEqual(self.a.read("konsolen-favoriten.json"), {"snes/a": True})

    def test_ohne_ordner_wird_gesammelt(self):
        """Das NAS ist weg: Nichts geht verloren, und danach kommt alles an."""
        self.same_start("konsolen-favoriten.json", {"snes/a": True})
        os.rename(self.shared, self.shared.rstrip("/") + "-weg")
        self.a.change("konsolen-favoriten.json", {"snes/a": True, "snes/b": True}, NOW + 60)
        self.a.run(NOW + 61)
        self.assertFalse(os.path.exists(self.shared))
        os.rename(self.shared.rstrip("/") + "-weg", self.shared)
        self.a.run(NOW + 91)
        self.b.run(NOW + 92)
        self.assertEqual(self.b.read("konsolen-favoriten.json"), {"snes/a": True, "snes/b": True})


if __name__ == "__main__":
    unittest.main()
