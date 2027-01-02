"""Kleiner Server nur für dieses Gerät: gibt der Oberfläche ES-DEs Bilder und Videos und die Titelmusik aus Namarr."""
import glob
import hashlib
import json
import mimetypes
import os
import re
import secrets
import select
import socket
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote

KINDS = {"covers", "marquees", "fanart", "screenshots", "titlescreens", "backcovers", "physicalmedia", "miximages"}
MAX_VIDEOS = 150
MINI_WIDTH = 480
WIDE_WIDTH = 1920
CHUNK = 256 * 1024


class Medien:
    def __init__(self, konsolen, cache: str, call, music, picture, trailer):
        self.konsolen, self.cache, self.music, self.picture, self.trailer = konsolen, cache, music, picture, trailer
        self.token = secrets.token_urlsafe(16)
        self.convert = threading.Lock()
        self.shrink = threading.Semaphore(4)
        self.asked = 0.0
        self.round = 0
        outer = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, *_args):
                pass

            def do_GET(self):
                try:
                    path = outer.find([unquote(p) for p in self.path.split("?")[0].strip("/").split("/", 3)], self.connection)
                    outer.send(self, path)
                except (BrokenPipeError, ConnectionResetError):
                    self.close_connection = True

            def do_POST(self):
                """/<Schlüssel>/<Aufruf> mit den Angaben als JSON-Liste; nur für main.py."""
                token, _, name = self.path.strip("/").partition("/")
                args = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or "[]")
                known = secrets.compare_digest(token.encode(), outer.token.encode())
                body = json.dumps(call(name, args)).encode() if known else b"{}"
                self.send_response(200 if known else 404)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.server.daemon_threads = True
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.server.server_port}/{self.token}"

    def find(self, parts: list[str], client: socket.socket) -> str | None:
        """/<Schlüssel>/<Art>/<Konsole>/<Spiel ohne Endung> oder /<Schlüssel>/<musik, trailer, bild oder kachel>/<Titel>"""
        if len(parts) < 3 or not secrets.compare_digest(parts[0].encode(), self.token.encode()):
            return None
        kind, system, stem = parts[1], parts[2], parts[3] if len(parts) > 3 else ""
        if kind == "regal":
            return self.shelf("/".join(parts[2:]))
        if kind == "art":
            return self.konsolen.art(system)
        if kind == "schrift":
            return self.konsolen.art(system, "logos", "svg")
        if kind == "musik":
            return self.music(system) if re.fullmatch(r"\d+|(?:movie|series)-tt\d+", system) else None
        if kind == "trailer":
            return self.trailer(system)
        if kind in ("bild", "kachel"):
            return self.picture(system, kind == "kachel")
        if kind == "videos":
            source = self.konsolen.media(system, "videos", stem)
            return self.video(source) if source else None
        if kind == "mini":
            source = self.konsolen.media(system, "covers", stem)
            self.asked = time.monotonic()
            return self.mini(source, client) if source else None
        if kind == "wide":
            source = self.konsolen.media(system, "fanart", stem)
            return self.mini(source, client, WIDE_WIDTH) if source else None
        return self.konsolen.media(system, kind, stem) if kind in KINDS else None

    @staticmethod
    def shelf(name: str) -> str | None:
        """Das Regal: Programm, Holz, Licht und Schriften liegen neben dieser Datei."""
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "regal", name)
        return path if re.fullmatch(r"(?:schriften/)?[a-z0-9-]+\.(?:js|json|bin|webp|woff2)", name) and os.path.isfile(path) else None

    def prepare(self, system: str, stems: list[str]):
        """Legt die kleinen Cover einer Konsole im Hintergrund an, damit auch weite Sprünge sofort Bilder zeigen."""
        self.round += 1
        mine = self.round

        def run():
            for stem in stems:
                # Was gerade zu sehen ist, geht vor.
                while time.monotonic() - self.asked < 0.6 and mine == self.round:
                    time.sleep(0.2)
                if mine != self.round:
                    return
                try:
                    if source := self.konsolen.media(system, "covers", stem):
                        self.mini(source)
                except OSError:
                    return

        threading.Thread(target=run, daemon=True).start()

    def stop_preparing(self):
        self.round += 1

    @staticmethod
    def gone(client: socket.socket | None) -> bool:
        """Beim schnellen Blättern bricht die Oberfläche Anfragen ab; die müssen niemanden mehr aufhalten."""
        if client is None or not select.select([client], [], [], 0)[0]:
            return False
        try:
            return client.recv(1, socket.MSG_PEEK) == b""
        except OSError:
            return True

    def mini(self, source: str, client: socket.socket | None = None, width: int = MINI_WIDTH) -> str | None:
        """Verkleinertes Bild auf diesem Gerät; die Originale sind oft über 1 MB groß und liegen meist im Netzwerk."""
        info = os.stat(source)
        name = hashlib.sha256(f"{source}|{info.st_size}|{int(info.st_mtime)}{"" if width == MINI_WIDTH else width}".encode()).hexdigest()[:24]
        folder = os.path.join(os.path.dirname(self.cache), "cover", name[:2])
        target = os.path.join(folder, f"{name}.webp")
        if os.path.exists(target):
            return target
        os.makedirs(folder, exist_ok=True)
        work = f"{target}.{secrets.token_hex(4)}"
        command = ["nice", "-n", "5", "ffmpeg", "-y", "-v", "error", "-threads", "1", "-i", source, "-vf", f"scale='min({width},iw)':-2:flags=area",
                   "-frames:v", "1", "-c:v", "libwebp", "-quality", "80", "-compression_level", "2", "-f", "webp", work]
        with self.shrink:
            if self.gone(client):
                return None
            try:
                run = subprocess.run(command, env={"PATH": "/usr/bin:/bin", "HOME": self.cache}, stdin=subprocess.DEVNULL, capture_output=True, timeout=30)
            except subprocess.TimeoutExpired:
                run = None
        if run is None or run.returncode != 0:
            if os.path.exists(work):
                os.remove(work)
            return source
        os.replace(work, target)
        return target

    def video(self, source: str) -> str | None:
        """Steams Oberfläche kann kein H.264; beim ersten Ansehen wird umgewandelt, danach liegt es bereit."""
        info = os.stat(source)
        name = hashlib.sha256(f"{source}|{info.st_size}|{int(info.st_mtime)}".encode()).hexdigest()[:24]
        target = os.path.join(self.cache, f"{name}.mp4")
        with self.convert:
            if os.path.exists(target):
                os.utime(target)
                return target
            os.makedirs(self.cache, exist_ok=True)
            work = target + ".neu"
            env = {"PATH": "/usr/bin:/bin", "HOME": self.cache, "SVT_LOG": "1"}
            command = ["nice", "-n", "10", "ffmpeg", "-y", "-v", "error", "-i", source, "-map", "0:v:0", "-map", "0:a:0?", "-c:v", "libsvtav1", "-preset", "12", "-crf", "40",
                       "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-f", "mp4", work]
            run = subprocess.run(command, env=env, stdin=subprocess.DEVNULL, capture_output=True, timeout=90)
            if run.returncode != 0:
                return None
            os.replace(work, target)
            for old in sorted(glob.glob(os.path.join(self.cache, "*.mp4")), key=os.path.getmtime)[:-MAX_VIDEOS]:
                os.remove(old)
            return target

    @staticmethod
    def send(request: BaseHTTPRequestHandler, path: str | None):
        if not path:
            request.send_response(404)
            request.send_header("Content-Length", "0")
            request.end_headers()
            return
        if path.startswith("https://"):
            request.send_response(302)
            request.send_header("Location", path)
            request.send_header("Content-Length", "0")
            request.end_headers()
            return
        size = os.path.getsize(path)
        start, end = 0, size - 1
        wanted = re.fullmatch(r"bytes=(\d+)-(\d*)", request.headers.get("Range", ""))
        if wanted and int(wanted[1]) < size:
            start, end = int(wanted[1]), min(int(wanted[2] or end), end)
        request.send_response(206 if wanted else 200)
        if wanted:
            request.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        request.send_header("Content-Type", mimetypes.guess_type(path)[0] or "application/octet-stream")
        request.send_header("Content-Length", str(end - start + 1))
        request.send_header("Accept-Ranges", "bytes")
        request.send_header("Cache-Control", "max-age=3600")
        # Nur mit dem Schlüssel in der Adresse erreichbar; 3D-Grafik darf fremde Bilder sonst nicht benutzen.
        request.send_header("Access-Control-Allow-Origin", "*")
        request.end_headers()
        with open(path, "rb") as f:
            f.seek(start)
            left = end - start + 1
            while left > 0 and (data := f.read(min(CHUNK, left))):
                request.wfile.write(data)
                left -= len(data)
