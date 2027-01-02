"""Nächtliche Pflege mit nachgestelltem Flatpak, Imageladen und Plugin-Ordner."""
import io
import json
import os
import subprocess
import unittest
from unittest import mock

from hilfe import Fall

import pflege

MPV = "io.mpv.Mpv"


class Flatpak:
    """Ein Paket mit Fassungen; `broken` starten nicht, `offline` lässt Holen scheitern."""

    def __init__(self, now: str, latest: str, broken: set[str]):
        self.now, self.latest, self.broken, self.offline, self.updates = now, latest, broken, False, 0

    def run(self, *argv, timeout=0):
        done = lambda text="", code=0: subprocess.CompletedProcess(argv, code, text)
        words = [a for a in argv if a not in ("env", "LC_ALL=C")][1:]
        if words[0] == "list":
            return done(MPV)
        if words[0] == "run":
            return done(code=int(self.now in self.broken))
        if words[0] == "info":
            return done(self.now if "--show-commit" in words else "flathub" if "--show-origin" in words else f"Version: {self.now}")
        if words[0] == "remote-info":
            return done(self.latest)
        if words[0] == "update":
            wanted = next((w.partition("=")[2] for w in words if w.startswith("--commit=")), self.latest)
            if self.offline and wanted != self.latest:
                return done("error: Unable to connect", 1)
            self.updates += 1
            self.now = wanted
            return done()
        raise AssertionError(argv)


class Pflege(Fall):
    def setUp(self):
        super().setUp()
        for name, value in {"DATA": self.at("data", ""), "STATE": self.at("data", "pflege.json"), "VERSIONS": self.at("data", "fassungen"), "PLUGIN": self.at("plugin", ""),
                            "wait_free": lambda *_args, **_more: None}.items():
            patch = mock.patch.object(pflege, name, value)
            patch.start()
            self.addCleanup(patch.stop)
        mute = mock.patch("builtins.print")
        mute.start()
        self.addCleanup(mute.stop)

    def night(self, flatpak: Flatpak) -> dict:
        with mock.patch.object(pflege, "run", flatpak.run), mock.patch.object(pflege.shutil, "which", lambda _n: "/usr/bin/flatpak"):
            care = pflege.Care()
            care.step("programme", care.flatpaks)
        return care.state

    def test_kaputte_fassung_wird_zurueckgeholt_und_uebersprungen(self):
        mpv = Flatpak("eins", "zwei", {"zwei"})
        self.night(mpv)
        self.assertEqual(mpv.now, "eins")
        self.night(mpv)
        self.assertEqual((mpv.now, mpv.updates), ("eins", 2))

    def test_gescheitertes_zurueckholen_wird_nachgeholt(self):
        """Die neue Fassung startet nicht, und beim Zurückholen fehlt das Netz: In der nächsten Nacht muss der alte Player wiederkommen."""
        mpv = Flatpak("eins", "zwei", {"zwei"})
        mpv.offline = True
        self.assertIn("connect", self.night(mpv)["steps"]["programme"]["problem"])
        self.assertEqual(mpv.now, "zwei")
        mpv.offline = False
        self.night(mpv)
        self.assertEqual(mpv.now, "eins")

    def test_reparierte_fassung_kommt_auch_nach_gescheitertem_zurueckholen(self):
        mpv = Flatpak("eins", "zwei", {"zwei"})
        mpv.offline = True
        self.night(mpv)
        mpv.latest = "drei"
        self.night(mpv)
        self.assertEqual(mpv.now, "drei")

    # Heimspiel selbst

    def compared(self, script: str | None) -> str | None:
        path = self.at("vergleich")
        if script:
            with open(path, "w", encoding="utf-8") as f:
                f.write(f"#!/bin/sh\n{script}\n")
            os.chmod(path, 0o755)
        with mock.patch.object(pflege, "COMPARE", path):
            care = pflege.Care()
            care.step("vergleich", care.compare)
        return care.state["steps"]["vergleich"]["problem"]

    def test_vergleich(self):
        self.assertIsNone(self.compared(None))
        self.assertIsNone(self.compared("echo Alles gleich"))
        self.assertEqual(self.compared("echo Cemu; echo Eden; exit 3"), "Cemu, Eden")
        self.assertEqual(self.compared("seq 7; exit 3"), "1, 2, 3, 4, 5 und 2 weitere")
        self.assertIn("ging nicht (weg)", self.compared("echo weg; exit 1"))

    def version(self, folder: str, number: str):
        for name, text in {"dist/index.js": f"js {number}", "dist/pflege.py": "", f"dist/nur-{number}.py": "", "main.py": f"py {number}", "package.json": json.dumps({"version": number})}.items():
            path = os.path.join(folder, name)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                f.write(text)

    def update(self, answers: list) -> dict:
        """Eine Nacht mit Fassung 2 als neuester; `answers`: was das Neuladen der Reihe nach meldet."""
        release = {"tag_name": "v0.2.0", "assets": [{"name": pflege.ARCHIVE, "digest": "sha256:0", "browser_download_url": "https://beispiel.invalid/"}]}
        answers = iter(answers)

        def reload(_version):
            answer = next(answers)
            if isinstance(answer, Exception):
                raise answer
            return answer

        with mock.patch.object(pflege.urllib.request, "urlopen", lambda *_a, **_m: io.BytesIO(json.dumps(release).encode())), \
                mock.patch.object(pflege, "fetch", lambda _url, _digest, target: self.version(target, "0.2.0")), mock.patch.object(pflege, "reload", reload):
            care = pflege.Care()
            care.step("heimspiel", care.heimspiel)
        return pflege.load(pflege.STATE, {})

    def files(self) -> list:
        return sorted(os.listdir(os.path.join(pflege.PLUGIN, "dist")))

    def test_neue_fassung(self):
        self.version(pflege.PLUGIN, "0.1.0")
        self.update([None])
        self.assertEqual(pflege.installed(), "0.2.0")
        self.assertEqual(self.files(), ["index.js", "nur-0.2.0.py", "pflege.py"])

    def test_fremder_ordner_gilt_nicht_als_kaputte_fassung(self):
        locked = self.at("plugin", "dist", "regal")
        os.makedirs(locked)
        os.chmod(locked, 0o555)
        self.addCleanup(os.chmod, locked, 0o755)
        state = self.update([None])
        self.assertIn("gehört jemand anderem", state["steps"]["heimspiel"]["problem"])
        self.assertEqual(state["bad"], {})

    def test_zurueck_nach_fehlschlag(self):
        self.version(pflege.PLUGIN, "0.1.0")
        state = self.update(["die Oberfläche lädt nicht", None])
        self.assertEqual(pflege.installed(), "0.1.0")
        self.assertEqual(self.files(), ["index.js", "nur-0.1.0.py", "pflege.py"])
        self.assertEqual(state["bad"]["heimspiel"], "0.2.0")

    def test_haengt_auch_die_alte_fassung_erfaehrt_man_es(self):
        """Antwortet Steam nach dem Zurückstellen nicht mehr rechtzeitig, ist das kein „gerade in Benutzung“."""
        self.version(pflege.PLUGIN, "0.1.0")
        state = self.update(["die Oberfläche lädt nicht", TimeoutError("timed out")])
        self.assertEqual(pflege.installed(), "0.1.0")
        self.assertIn("lief nicht", state["steps"]["heimspiel"]["problem"])


if __name__ == "__main__":
    unittest.main()
