"""Starten und Beenden: was Steam aufruft, was es beim Beenden von Hand abbricht, und was main.py dafür bereitlegt."""
import json
import os
import signal
import subprocess
import sys
import threading
import time
import unittest

from hilfe import PY, ROOT, Fall

# Ein Emulator, der beim Beenden noch kurz seinen Spielstand schreibt. Beim zweiten Signal gibt er auf, wie RetroArch.
EMULATOR = """
import os, signal, sys, time
def ende(*_):
    signal.signal(signal.SIGTERM, lambda *_: os._exit(1))
    time.sleep(0.4)
    open(sys.argv[2], "w").write("gesichert")
    sys.exit(0)
signal.signal(signal.SIGTERM, ende)
signal.signal(signal.SIGINT, ende)
open(sys.argv[1], "w").close()
time.sleep(30)
"""
# Ein mpv, das nur so viel kann, wie film.py und sender.py brauchen: Es läuft bei Minute zehn von neunzig.
PLAYER = """
import json, os, socket, sys, time
address = next(a.partition("=")[2] for a in sys.argv if a.startswith("--input-ipc-server="))
server = socket.socket(socket.AF_UNIX)
server.bind(address)
server.listen()
client, _ = server.accept()
say = lambda **event: client.sendall(json.dumps(event).encode() + b"\\n")
say(event="property-change", name="duration", data=5400.0)
say(event="property-change", name="time-pos", data=600.0)
say(event="playback-restart")
time.sleep(0.3)
open(os.environ["LAEUFT"], "w").close()
time.sleep(30)
"""


def wait_for(path: str):
    for _ in range(200):
        if os.path.exists(path):
            return
        time.sleep(0.05)
    raise AssertionError(f"{path} kam nicht")


class Beenden(Fall):
    """„Spiel beenden“ in Steam und Herunterfahren schicken SIGTERM."""

    def script(self, name: str, text: str) -> str:
        with open(self.at(name), "w", encoding="utf-8") as f:
            f.write(text)
        return self.at(name)

    def test_emulator_darf_noch_sichern(self):
        self.emulator([])

    def test_emulator_in_einer_huelle_darf_noch_sichern(self):
        """Flatpak steckt das Programm in eine Hülle, die „Beenden“ nicht weitergibt: Ohne sie lief es weiter, bis Steam es abwürgte."""
        self.emulator(["bash", self.script("huelle.sh", '"$@"\nexit $?\n')])

    def emulator(self, wrapper: list[str]):
        job = {"argv": [*wrapper, sys.executable, self.script("emulator.py", EMULATOR), self.at("da"), self.at("stand")], "env": {}, "cwd": self.folder, "key": "snes/spiel", "played": self.at("gespielt.json")}
        with open(self.at("lauf", "start.json"), "w", encoding="utf-8") as f:
            json.dump(job, f)
        process = subprocess.Popen([sys.executable, os.path.join(PY, "starten.py"), self.at("lauf")], env={**os.environ, "HOME": self.folder}, start_new_session=True)
        self.addCleanup(process.kill)
        wait_for(self.at("da"))
        # So macht es Steam: erst die ganze Gruppe, gleich danach noch einmal das gestartete Programm
        os.killpg(process.pid, signal.SIGINT)
        time.sleep(0.001)
        process.send_signal(signal.SIGTERM)
        process.wait(timeout=15)
        self.assertTrue(os.path.exists(self.at("stand")), "Der Emulator wurde abgewürgt, bevor er sichern konnte")
        with open(self.at("gespielt.json"), encoding="utf-8") as f:
            self.assertIn("snes/spiel", json.load(f))

    def play(self, program: str, job: dict, runs: int = 1):
        job = {**job, "player": [sys.executable, self.script("mpv.py", PLAYER)]}
        with open(self.at("auftrag.json"), "w", encoding="utf-8") as f:
            json.dump(job, f)
        code = f"import sys; sys.path.insert(0, {PY!r}); import cec; cec.POST = {self.at('post')!r}; import {program}; {program}.main()"
        process = subprocess.Popen([sys.executable, "-c", code, self.at("auftrag.json")], env={**os.environ, "HOME": self.folder, "LAEUFT": self.at("laeuft")}, stderr=subprocess.DEVNULL)
        self.addCleanup(process.kill)
        wait_for(self.at("laeuft"))
        for _ in range(runs):
            process.send_signal(signal.SIGTERM)
        process.wait(timeout=15)

    def test_film_merkt_sich_die_stelle(self):
        self.play("film", {"url": "film.mkv", "title": "Film", "result": self.at("stand.json")})
        with open(self.at("stand.json"), encoding="utf-8") as f:
            self.assertEqual(json.load(f)["position"], 600)

    def test_film_merkt_sich_die_stelle_auch_bei_zweimal_beenden(self):
        """Steam beendet alle Programme des Spiels, und starten.py gibt es noch einmal weiter."""
        self.play("film", {"url": "film.mkv", "title": "Film", "result": self.at("stand.json")}, runs=2)
        self.assertTrue(os.path.exists(self.at("stand.json")))

    def test_fernsehen_merkt_sich_den_sender(self):
        self.play("sender", {"index": 0, "channels": [{"id": "eins", "name": "Eins", "url": "http://beispiel.invalid/"}], "result": self.at("zuletzt.json")})
        with open(self.at("zuletzt.json"), encoding="utf-8") as f:
            self.assertEqual(json.load(f)["channel"], "eins")


if __name__ == "__main__":
    unittest.main()
