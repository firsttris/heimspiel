"""main.py ohne Decky: was die Oberfläche bekommt, wenn Bilder nicht kommen oder zwei Dinge zugleich geschehen."""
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


if __name__ == "__main__":
    unittest.main()
