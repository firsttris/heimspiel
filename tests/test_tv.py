"""Live-TV, wenn eine der freien Listen gerade nicht antwortet. Die Listen sind erfunden."""
import threading
import unittest
from unittest import mock

from hilfe import Fall

import tv
from ablage import read

NOW = 1_800_000_000
HOUR = 3600


def m3u(*names: str) -> bytes:
    return "\n".join(["#EXTM3U", *(f'#EXTINF:-1 tvg-id="{n}.de",{n}\nhttp://beispiel.invalid/{n}' for n in names)]).encode()


def xmltv(*names: str) -> bytes:
    """Zwei Tage lang alle sechs Stunden eine Sendung."""
    shows = "".join(
        f'<programme channel="{n}.de" start="202701{day}{hour:02}0000 +0000" stop="202701{day}{hour + 5:02}5900 +0000"><title>Sendung {n}</title></programme>'
        for n in names for day in (15, 16) for hour in (0, 6, 12, 18))
    return f"<tv>{shows}</tv>".encode()


class LiveTv(Fall):
    def setUp(self):
        super().setUp()
        pack = {"label": "x", "badge": "x", "color": "#000", "default": True}
        packs = [{**pack, "id": "dach", "sources": [{"url": "eins"}, {"url": "zwei"}], "epg": ["epg-eins", "epg-zwei"]}, {**pack, "id": "pluto", "sources": [{"url": "drei"}]}]
        self.answers = {"eins": m3u("Alpha", "Beta"), "zwei": m3u("Gamma", "Beta"), "drei": m3u("Delta"), "epg-eins": xmltv("Alpha", "Beta"), "epg-zwei": xmltv("Gamma")}
        self.down, self.lost, self.asked, self.now = set(), set(), [], NOW

        def download(url: str, *_args) -> bytes:
            self.asked.append(url)
            if url in self.down:
                raise TimeoutError("timed out")
            return self.answers[url]

        # Das Programm kommt sonst im Hintergrund; hier gleich.
        at_once = mock.Mock(Lock=threading.Lock, Thread=lambda target, daemon: mock.Mock(start=target))
        for patch in (mock.patch.object(tv, "PACKS", packs), mock.patch.object(tv, "_download", download), mock.patch.object(tv, "threading", at_once), mock.patch.object(tv, "gone", lambda url: url in self.lost),
                      mock.patch.object(tv.Tv, "_learn_ratings", lambda *_a: None), mock.patch("time.time", lambda: self.now)):
            patch.start()
            self.addCleanup(patch.stop)
        self.tv = tv.Tv(self.folder, self.at("data", ""), self.at("settings", ""))

    def names(self) -> list[str]:
        return [c["name"] for c in self.tv.channels(False)["channels"]]

    def test_faellt_eine_liste_aus_bleiben_ihre_sender(self):
        self.assertEqual(self.names(), ["Alpha", "Beta", "Gamma", "Delta"])
        self.now += 7 * HOUR
        self.down = {"eins"}
        self.assertEqual(set(self.names()), {"Alpha", "Beta", "Gamma", "Delta"})

    def test_verschwundene_sender_fehlen_und_der_naechste_eintrag_rueckt_nach(self):
        self.answers["zwei"] = m3u("Gamma", "Beta").replace(b"invalid/Beta", b"invalid/Beta2")
        self.lost = {"http://beispiel.invalid/Beta", "http://beispiel.invalid/Delta"}
        self.names()
        self.now += 7 * HOUR
        self.names()
        found = {c["name"]: c["url"] for c in read(self.tv.cache_path, {})["channels"]}
        # Delta gehört zu Pluto, dort wird nicht nachgesehen.
        self.assertEqual(found, {"Alpha": "http://beispiel.invalid/Alpha", "Gamma": "http://beispiel.invalid/Gamma", "Beta": "http://beispiel.invalid/Beta2", "Delta": "http://beispiel.invalid/Delta"})

    def test_ist_das_eigene_netz_gestoert_bleibt_alles(self):
        self.lost = {f"http://beispiel.invalid/{n}" for n in ("Alpha", "Beta", "Gamma")}
        self.names()
        self.now += 7 * HOUR
        self.assertEqual(self.names(), ["Alpha", "Beta", "Gamma", "Delta"])

    def test_weitergereichte_zugaenge_zaehlen_nicht(self):
        for url in ("http://203.0.113.9:25461/name/passwort/25849", "http://iptv.example:8080/name/passwort/123", "http://iptv.example/live/name/passwort/123.ts", "http://203.0.113.9/RSI1/index.m3u8"):
            self.assertTrue(tv.shady(url), url)
        for url in ("https://daserste-live.ard-mcdn.de/daserste/live/hls/de/master.m3u8", "https://58b42f6c8c9bf.streamlock.net:8080/live/RTS2015/playlist.m3u8"):
            self.assertFalse(tv.shady(url), url)

    def test_nach_einem_ausfall_wird_bald_wieder_gefragt(self):
        self.down = {"eins"}
        self.assertNotIn("Alpha", self.names())
        self.down = set()
        self.now += 2 * HOUR
        self.assertIn("Alpha", self.names())

    def test_was_die_liste_streicht_verschwindet(self):
        self.names()
        self.now += 7 * HOUR
        self.answers["eins"] = m3u("Beta")
        self.assertEqual(set(self.names()), {"Beta", "Gamma", "Delta"})

    def test_abgewaehltes_paket_kommt_nicht_zurueck(self):
        self.names()
        self.tv.setup(packs=["dach"])
        self.down = {"eins"}
        self.assertNotIn("Delta", self.names())

    def test_faellt_ein_programm_aus_bleibt_das_alte(self):
        self.names()
        alpha = lambda: read(self.tv.epg_path, {})["programmes"].get("Alpha.de")
        self.assertTrue(alpha())
        self.now += 9 * HOUR
        self.down = {"epg-eins"}
        self.names()
        self.assertTrue(alpha())
        # Und es wird nicht erst nach acht Stunden wieder gefragt.
        self.now += 2 * HOUR
        self.asked.clear()
        self.names()
        self.assertIn("epg-eins", self.asked)


if __name__ == "__main__":
    unittest.main()
