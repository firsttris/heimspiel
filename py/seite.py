"""Steams Entwicklerschnittstelle: mit einer Seite reden, die Steam gerade zeigt."""
import base64
import json
import os
import socket
import struct
import threading
import urllib.request

DEVTOOLS = "127.0.0.1", 8080


def pages() -> list:
    host, port = DEVTOOLS
    with urllib.request.urlopen(f"http://{host}:{port}/json", timeout=10) as r:
        return json.load(r)


class Page:
    """Eine Verbindung; `read` liefert alles, was kommt, auch Ereignisse zwischen den Antworten."""

    def __init__(self, page: dict, timeout: float | None = 60):
        host, port = DEVTOOLS
        path = page["webSocketDebuggerUrl"].split("/", 3)[3]
        self.socket = socket.create_connection((host, port), timeout=10)
        self.count = 0
        self.writing = threading.Lock()
        try:
            key = base64.b64encode(os.urandom(16)).decode()
            self.socket.sendall(f"GET /{path} HTTP/1.1\r\nHost: {host}:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                                f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n".encode())
            self.file = self.socket.makefile("rb")
            if b" 101 " not in self.file.readline():
                raise RuntimeError("Steam lässt keine Verbindung zu")
            while self.file.readline().strip():
                pass
        except BaseException:
            self.socket.close()
            raise
        self.socket.settimeout(timeout)

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.close()

    def close(self):
        try:
            # Weckt auch, wer gerade liest.
            self.socket.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass
        self.socket.close()

    def send(self, method: str, **params) -> int:
        with self.writing:
            self.count += 1
            body = json.dumps({"id": self.count, "method": method, "params": params}).encode()
            size = bytes([0x80 | 126]) + struct.pack(">H", len(body)) if len(body) < 1 << 16 else bytes([0x80 | 127]) + struct.pack(">Q", len(body))
            # Die Maske verlangt das Protokoll; geheim ist hier nichts, und mit Nullen bleibt der Text, wie er ist.
            self.socket.sendall(b"\x81" + size + bytes(4) + body)
            return self.count

    def read(self) -> dict:
        text = b""
        while True:
            head = self.file.read(2)
            if len(head) < 2 or head[0] & 15 == 8:
                raise ConnectionError("Die Seite ist zu")
            size = head[1] & 127
            if size > 125:
                size = int.from_bytes(self.file.read(2 if size == 126 else 8), "big")
            part = self.file.read(size)
            # Ping und Ähnliches
            if head[0] & 15 > 2:
                continue
            text += part
            if head[0] & 0x80:
                return json.loads(text)

    def call(self, method: str, **params) -> dict:
        number = self.send(method, **params)
        while True:
            message = self.read()
            if message.get("id") == number:
                return message.get("result", {})


def evaluate(title: str, expression: str, timeout: float = 60):
    page = next((p for p in pages() if p["title"] == title), None)
    if not page:
        raise RuntimeError("Steam läuft nicht")
    with Page(page, timeout) as tab:
        result = tab.call("Runtime.evaluate", expression=expression, awaitPromise=True, returnByValue=True)
    if "exceptionDetails" in result:
        raise RuntimeError((result["exceptionDetails"].get("exception") or {}).get("description", "Fehler")[:200])
    return result["result"].get("value")
