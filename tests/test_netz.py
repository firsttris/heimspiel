"""Die Verbindung bricht mitten in der Antwort ab, oder ein Sender antwortet gar nicht. Alles gegen einen Server auf diesem Rechner."""
import json
import os
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock

from hilfe import Fall

import mediathek
import namarr
import rubriken
import titel
import tv
from ablage import read, write
from filme import Filme
from konsolen import Fehler


class Server(Fall):
    def setUp(self):
        super().setUp()
        self.body, self.cut = b"{}", 0
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass

            def do_GET(self):
                self.rfile.read(int(self.headers.get("Content-Length") or 0))
                self.send_response(200)
                self.send_header("ETag", '"eins"')
                self.send_header("Content-Length", str(len(outer.body)))
                self.end_headers()
                self.wfile.write(outer.body[: len(outer.body) - outer.cut])

            do_POST = do_PUT = do_GET

        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.url = f"http://127.0.0.1:{server.server_port}"
        no_proxy = mock.patch.dict(os.environ, {"no_proxy": "127.0.0.1"})
        no_proxy.start()
        self.addCleanup(no_proxy.stop)

    def answer(self, value, cut: int = 0):
        self.body, self.cut = json.dumps(value).encode(), cut

    def test_namarr_bricht_ab(self):
        self.answer({"titles": []}, cut=5)
        with self.assertRaises(namarr.NamarrFehler):
            namarr.ask({"url": self.url}, "/api/library/titles")

    def test_mediathek_bricht_ab_und_die_alte_liste_bleibt(self):
        found = mediathek.Mediathek(self.folder, self.at("data", ""), self.at("settings", ""))
        show = {"item": {"id": "abc", "channel": "ARD", "topic": "Reihe", "title": "Folge", "timestamp": 1}, "single": True}
        write(found.cache_path, {"ARD": {"at": 1, "deep": 1, "shows": [show]}})
        self.answer({"result": {"results": []}}, cut=5)
        with mock.patch.object(mediathek, "API", self.url):
            page = found.browse(channel="ARD")
        self.assertEqual([x["item"]["id"] for x in page["shows"]], ["abc"])
        self.assertIn("error", page)

    def test_rubrik_bricht_ab(self):
        self.answer({"widgets": []}, cut=5)
        with self.assertRaises(Fehler):
            titel._get(self.url)
        self.assertEqual(titel._try(self.url), {})

    def test_halbe_senderliste_gilt_nicht(self):
        self.body, self.cut = b"#EXTM3U\n" * 100, 300
        with self.assertRaises(OSError):
            tv._download(self.url)
        self.cut = 0
        self.assertEqual(len(tv._download(self.url)), 800)

    def test_halbe_titelmusik_bleibt_nicht_liegen(self):
        """Sonst gälte sie für immer als vollständig, denn der Server meldet beim nächsten Mal: unverändert."""
        films = Filme(self.folder, self.at("data", ""), self.at("settings", ""))
        write(films.config, {"url": self.url, "token": "x"})
        self.body, self.cut = b"m" * 1000, 400
        self.assertIsNone(films.music("1"))
        self.assertEqual(read(films.tags, {}), {})
        self.cut = 0
        with open(films.music("1"), "rb") as f:
            self.assertEqual(len(f.read()), 1000)


NOW = 1_800_000_000


def title(ref: str, **more) -> dict:
    return titel._title(ref, title=ref, duration=7200, **more)


class Seite(Fall):
    """Ein Bereich der Mediathek aus mehreren Quellen."""

    def setUp(self):
        super().setUp()
        self.found = rubriken.Rubriken(self.folder, self.at("data", ""), self.at("settings", ""))
        self.now, self.down = NOW, set()
        source = lambda name: lambda _page: self.fail_or(name)
        nothing = mock.Mock(rows=lambda _area: [])
        self.found.others = {k: nothing for k in self.found.others}
        for patch in (mock.patch.object(rubriken, "_ard_rows", source("ard")), mock.patch.object(rubriken, "_zdf_rows", source("zdf")), mock.patch("time.time", lambda: self.now)):
            patch.start()
            self.addCleanup(patch.stop)

    def fail_or(self, name: str) -> list[dict]:
        if name in self.down:
            raise Fehler("antwortet nicht")
        return [{"title": f"Filme {name}", "titles": [title(f"{name}:film-{n}") for n in range(4)]}]

    def refs(self, page: dict) -> set[str]:
        return {t["ref"].split(":")[0] for r in page["rows"] for t in r["titles"]}

    def test_ein_aussetzer_raeumt_den_sender_nicht_weg(self):
        """Antwortet die ARD einmal nicht, bleibt das zuletzt Gelesene stehen, statt für alle Geräte zu verschwinden."""
        self.assertEqual(self.refs(self.found.page("filme")), {"ard", "zdf"})
        self.now += 3600
        self.down = {"ard"}
        page = self.found.page("filme")
        self.assertEqual(self.refs(page), {"ard", "zdf"})
        self.assertIn("error", page)
        self.down = set()
        self.assertNotIn("error", self.found.page("filme"))

    def test_bleibt_ein_sender_weg_geht_es_ohne_ihn_weiter(self):
        self.found.page("filme")
        self.now += 3 * 86400
        self.down = {"ard"}
        page = self.found.page("filme")
        self.assertEqual(self.refs(page), {"zdf"})
        self.assertNotIn("error", page)

    def test_angefangenes_laesst_sich_ueberall_fortsetzen(self):
        """„Weiterschauen“ unter „Von A bis Z“ zeigt auch Videos aus den Rubriken; ihre Adresse kennt nur der Sender."""
        film = title("zdf:film-1", picture="", sender="ZDF")
        with mock.patch.object(self.found, "_stream", lambda _ref: ("https://beispiel.invalid/film.mp4", [])):
            self.found.launch(film)
            write(self.found.mediathek._result(film["id"]), {"position": 600, "duration": 7200})
            begun = [x["id"] for x in self.found.mediathek.browse(cached=True)["watching"]]
            self.assertEqual(begun, [film["id"]])
            job = json.loads(self.found.mediathek.launch(begun[0])["job"]["argv"][-1])
        self.assertEqual(job["url"], "https://beispiel.invalid/film.mp4")
        self.assertEqual(job["start"], 597)


if __name__ == "__main__":
    unittest.main()
