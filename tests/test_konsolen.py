"""Konsolen aus ES-DE, mit einem nachgestellten ES-DE-Ordner."""
import os
import unittest
from unittest import mock

from hilfe import Fall

from konsolen import Konsolen

SYSTEMS = "".join(
    f'<system><name>{n}</name><fullname>{n}</fullname><path>%ROMPATH%/{n}</path><extension>.rom</extension><command label="E">%EMULATOR_X% %ROM%</command><theme>{n}</theme></system>' for n in ("gb", "snes"))


class Es(Fall):
    def setUp(self):
        super().setUp()
        for path, text in {
            "ES-DE/settings/es_settings.xml": '<?xml version="1.0"?>\n<string name="ROMDirectory" value="~/ROMs" />\n<string name="Theme" value="t" />',
            "res/systems/linux/es_systems.xml": f"<systemList>{SYSTEMS}</systemList>",
            "ROMs/gb/Ball.rom": "", "ROMs/snes/Rennen.rom": "", "ROMs/snes/Sprung.rom": "",
            "ES-DE/gamelists/gb/gamelist.xml": '<?xml version="1.0"?>\n<gameList><game><path>./Ball.rom</path><name>Ball &amp; Co</name></game></gameList>',
            "ES-DE/gamelists/snes/gamelist.xml": '<?xml version="1.0"?>\n<gameList><game><path>./Rennen.rom</path><name>Rennen</name></game></gameList>',
        }.items():
            self.write(path, text)
        patch = mock.patch.object(Konsolen, "resources", lambda _self: self.at("res", "").rstrip("/"))
        patch.start()
        self.addCleanup(patch.stop)
        self.konsolen = Konsolen(self.folder, self.at("data", ""), self.at("settings", ""))

    def write(self, path: str, text: str):
        with open(self.at(*path.split("/")), "w", encoding="utf-8") as f:
            f.write(text)

    def test_lesen(self):
        self.assertEqual({c["id"]: c["count"] for c in self.konsolen.consoles()}, {"gb": 1, "snes": 2})
        self.assertEqual([g["name"] for g in self.konsolen.games("gb")], ["Ball & Co"])

    def test_eine_kaputte_spieleliste_nimmt_nicht_alle_konsolen_mit(self):
        """Ging das Gerät beim Beenden von ES-DE aus, ist eine Liste halb oder enthält ein Steuerzeichen."""
        for broken in ('<?xml version="1.0"?>\n<gameList><game><path>./Renn', "<gameList><game><path>./Rennen.rom</path><name>Ren\x01nen</name></game></gameList>", ""):
            with self.subTest(broken):
                self.write("ES-DE/gamelists/snes/gamelist.xml", broken)
                self.assertEqual({c["id"]: c["count"] for c in self.konsolen.consoles()}, {"gb": 1, "snes": 2})
                self.assertIn("Rennen", [g["name"] for g in self.konsolen.games("snes")])
                self.assertEqual(self.konsolen.search("ball")["count"], 1)


if __name__ == "__main__":
    unittest.main()
