"""main.py ohne Decky: was die Oberfläche bekommt, wenn Bilder nicht kommen oder zwei Dinge zugleich geschehen."""
import base64
import importlib.util
import logging
import os
import sys
import threading
import types
import unittest
from unittest import mock

from hilfe import ROOT, Fall


class Main(Fall):
    def setUp(self):
        super().setUp()
        decky = types.ModuleType("decky")
        for name, folder in {"DECKY_USER_HOME": "home", "DECKY_PLUGIN_RUNTIME_DIR": "data", "DECKY_PLUGIN_SETTINGS_DIR": "settings", "DECKY_PLUGIN_DIR": "plugin", "DECKY_PLUGIN_LOG_DIR": "log"}.items():
            setattr(decky, name, self.at(folder, "").rstrip("/"))
        decky.DECKY_USER, decky.logger = "deck", logging.getLogger("stumm")
        decky.logger.addHandler(logging.NullHandler())
        decky.logger.propagate = False
        spec = importlib.util.spec_from_file_location("heimspiel_main", os.path.join(ROOT, "main.py"))
        self.main = importlib.util.module_from_spec(spec)
        with mock.patch.dict(sys.modules, {"decky": decky}):
            spec.loader.exec_module(self.main)

    def test_start_geht_auch_ohne_bild(self):
        """Logos aus freien Senderlisten haben Leerzeichen oder Umlaute in der Adresse; deshalb darf kein Sender ausfallen."""
        for address in ("https://beispiel.invalid/mein logo.png", "https://beispiel.invalid/sender/öffentlich.png", "https://[kaputt/logo.png"):
            with self.subTest(address):
                service = types.SimpleNamespace(call=lambda *_a, address=address: {"result": {"job": {"argv": ["film"]}, "art": {"cover": address, "hero": None}}})
                answer = self.main.launch(service, "tv_launch", "eins")
                self.assertIn("starten.py", answer["script"])
                self.assertEqual(answer["art"], {})

    def test_zwei_zugleich_schreiben_dieselbe_datei(self):
        """Die Startseite fragt manches doppelt; vier Helfer schreiben dann dieselbe Datei."""
        path, problems = self.at("data", "liste.json"), []
        long = [{"name": "x" * 50, "nummer": n} for n in range(300)]

        def work(n: int):
            try:
                for _ in range(60):
                    self.main.write_json(path, long[: 50 + 60 * n])
                    self.assertIsNotNone(self.main.read_json(path, None))
            except Exception as e:
                problems.append(repr(e))

        threads = [threading.Thread(target=work, args=(n,)) for n in range(4)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(problems, [])


    def test_startmenue_und_desktop(self):
        """Auf dem Desktop nur einmal: wer es dort löscht, soll es nicht nach jedem Start wiederhaben."""
        desktop = self.at("home", "Schreibtisch/")
        os.makedirs(desktop, exist_ok=True)
        entry, link = self.at("home", ".local/share/applications/heimspiel.desktop"), os.path.join(desktop, "heimspiel.desktop")
        with mock.patch.object(self.main.subprocess, "run", return_value=types.SimpleNamespace(stdout=desktop + "\n")):
            self.main.menu_setup()
            with open(link, encoding="utf-8") as f:
                self.assertIn("steam://open/bigpicture", f.read())
            self.assertTrue(os.access(entry, os.X_OK))
            os.remove(link)
            self.main.menu_setup()
        self.assertFalse(os.path.lexists(link))
        self.assertTrue(os.path.exists(entry))

    def test_symbol_kommt_sonst_vom_cover(self):
        """Nicht jedes Spiel hat bei SteamGridDB ein Symbol, und ohne Netz kommt auch das vorhandene nicht an."""
        game = "11111111-2222-3333-4444-555555555555"
        self.main.write_json(self.main.CONFIG, {"games": [{"id": game, "steamgriddb_icon_url": "https://beispiel.invalid/a.ico"}]})
        os.makedirs(f"{self.main.DATA}/artwork")
        with open(f"{self.main.DATA}/artwork/{game}.jpg", "wb") as f:
            f.write(b"\xff\xd8cover")
        with mock.patch.object(self.main, "download", return_value=b"\0\0\1\0symbol"):
            self.assertEqual(self.main.icon_source(game, None)["type"], "image/x-icon")
        with mock.patch.object(self.main, "download", side_effect=OSError):
            self.assertEqual(self.main.icon_source(game, None)["type"], "image/jpeg")
        self.assertIsNone(self.main.icon_source("../../etc", None))

    def test_symbol_bleibt_im_eigenen_ordner(self):
        png = base64.b64encode(b"\x89PNG...").decode()
        self.assertTrue(os.path.isfile(self.main.save_icon("youtube", png)))
        for name, data in (("../x", png), ("youtube", base64.b64encode(b"#!/bin/sh").decode())):
            with self.subTest(name), self.assertRaises(ValueError):
                self.main.save_icon(name, data)


if __name__ == "__main__":
    unittest.main()
