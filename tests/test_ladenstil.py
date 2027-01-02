"""Der Stil für Steams Shop gegen eine nachgestellte Seite: geteilte Nachrichten, abgerissene und neue Verbindungen."""
import json
import queue
import socket
import struct
import threading
import unittest
from unittest import mock

from hilfe import Fall

import ladenstil
import seite


class Steam:
    """Nimmt Verbindungen an wie Steam und beantwortet jede Frage; lange Antworten kommen in zwei Teilen."""

    def __init__(self):
        self.server = socket.create_server(("127.0.0.1", 0))
        self.got, self.links = queue.Queue(), []
        threading.Thread(target=self.serve, daemon=True).start()

    def serve(self):
        while True:
            try:
                link, _ = self.server.accept()
            except OSError:
                return
            self.links.append(link)
            threading.Thread(target=self.talk, args=(link,), daemon=True).start()

    def talk(self, link):
        f = link.makefile("rb")
        while f.readline().strip():
            pass
        link.sendall(b"HTTP/1.1 101 Switching Protocols\r\n\r\n")
        while len(head := f.read(2)) == 2:
            size = head[1] & 127
            if size > 125:
                size = int.from_bytes(f.read(2 if size == 126 else 8), "big")
            mask, body = f.read(4), f.read(size)
            ask = json.loads(bytes(c ^ mask[i % 4] for i, c in enumerate(body)))
            self.got.put(ask)
            value = ["https://store.akamai.steamstatic.com/" + "ö" * 200] if "querySelectorAll" in str(ask["params"]) else None
            result = {"identifier": "7"} if ask["method"].startswith("Page.add") else {"result": {"value": value}}
            text = json.dumps({"id": ask["id"], "result": result}, ensure_ascii=False).encode()
            for first, part in ((1, text[:50]), (0x80, text[50:])):
                link.sendall(bytes([first]) + (bytes([len(part)]) if len(part) < 126 else b"\x7e" + struct.pack(">H", len(part))) + part)


class Ladenstil(Fall):
    def setUp(self):
        super().setUp()
        self.steam, self.told = Steam(), queue.Queue()
        self.addCleanup(self.steam.server.close)
        address = self.steam.server.getsockname()
        page = {"type": "page", "url": "https://store.steampowered.com/app/1", "title": "x", "webSocketDebuggerUrl": "ws://x/devtools/page/1"}
        self.pages = [page]
        for patch in (mock.patch.object(seite, "DEVTOOLS", address), mock.patch.object(seite, "pages", lambda: self.pages)):
            patch.start()
            self.addCleanup(patch.stop)
        self.shop = ladenstil.Shop(self.told.put)
        self.addCleanup(self.shop.close)

    def test_stil_kommt_an_und_stildateien_zurueck(self):
        self.assertTrue(self.shop.open("body{}" * 20000))
        self.assertEqual(len(self.told.get(timeout=5)[0]), 237)
        sent = [self.steam.got.get(timeout=5) for _ in range(4)]
        self.assertIn("Page.addScriptToEvaluateOnNewDocument", [s["method"] for s in sent])

    def test_ohne_shop_keine_verbindung(self):
        self.pages = [{"type": "page", "url": "https://steamcommunity.com/?x=store.steampowered.com", "webSocketDebuggerUrl": ""}]
        self.assertFalse(self.shop.open(""))

    def test_gleich_nach_dem_schliessen_verbindet_es_neu(self):
        """Beim Neuladen des Plugins schließt die alte Oberfläche, während die neue schon öffnet."""
        self.shop.open("a")
        self.told.get(timeout=5)
        self.shop.close()
        self.assertTrue(self.shop.open("a"))
        self.assertTrue(self.told.get(timeout=5))
        self.assertEqual(len(self.steam.links), 2)

    def test_meldet_wenn_der_shop_zugeht(self):
        self.shop.open("a")
        self.told.get(timeout=5)
        self.steam.links[0].shutdown(socket.SHUT_RDWR)
        self.assertIsNone(self.told.get(timeout=5))
        self.assertTrue(self.shop.open("a"))


if __name__ == "__main__":
    unittest.main()
