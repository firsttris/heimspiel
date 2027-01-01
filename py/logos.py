"""Senderlogos und Bilder zu den Sendungen für den Live-TV-Player: laden, zuschneiden und als Rohbild für mpv ablegen."""
import hashlib
import os
import queue
import subprocess
import threading
import time
import urllib.request

LIGHT, DARK = (240, 240, 238), (28, 30, 36)
LOOK = 128
MAX_BYTES = 8_000_000
KEEP_S = 30 * 86400
WORKERS = 3
# Nur einfache Bilder und nur aus der Leitung: Eine fremde Datei soll ffmpeg nichts nachladen lassen.
FFMPEG = ["/usr/bin/ffmpeg", "-v", "error", "-nostdin", "-threads", "1", "-protocol_whitelist", "pipe", "-format_whitelist", "png_pipe,jpeg_pipe,webp_pipe,gif_pipe", "-i", "pipe:0"]


def _ffmpeg(data: bytes, filters: str, pixels: str, size: int) -> bytes:
    out = subprocess.run([*FFMPEG, "-filter_complex", filters, "-frames:v", "1", "-pix_fmt", pixels, "-f", "rawvideo", "pipe:1"], input=data, capture_output=True, timeout=20).stdout
    if len(out) != size:
        raise ValueError("Bild nicht lesbar")
    return out


def brightness(color) -> float:
    """Helligkeit, wie das Auge sie sieht, von 0 bis 1."""
    return 0.2126 * (color[0] / 255) ** 2.2 + 0.7152 * (color[1] / 255) ** 2.2 + 0.0722 * (color[2] / 255) ** 2.2


ON_LIGHT, ON_DARK = brightness(LIGHT), brightness(DARK)


def judge(rgba: bytes) -> tuple[tuple[int, int, int, int], tuple[int, int, int]]:
    """Ausschnitt mit Inhalt (x0, y0, x1, y1) und passende Kachelfarbe für ein Bild mit LOOK x LOOK Punkten."""
    alpha = rgba[3::4]
    if min(alpha) > 250:
        # Bild ohne Durchsichtigkeit: Kachel in der Farbe seines Randes.
        rim = [i for i in range(LOOK * LOOK) if i % LOOK in (0, LOOK - 1)]
        return (0, 0, LOOK, LOOK), tuple(sorted(rgba[4 * i + c] for i in rim)[len(rim) // 2] for c in range(3))
    seen = [i for i, a in enumerate(alpha) if a > 16]
    if not seen:
        raise ValueError("Leeres Bild")
    columns = [i % LOOK for i in seen]
    # Lesbar muss nur sein, was an die Kachel grenzt; Weiß in einem roten Kasten zählt nicht.
    clear = [a <= 16 for a in alpha]
    pale = dim = 0
    for i in seen:
        x, y = i % LOOK, i // LOOK
        if 3 <= x < LOOK - 3 and 3 <= y < LOOK - 3 and not (clear[i - 3] or clear[i + 3] or clear[i - 3 * LOOK] or clear[i + 3 * LOOK]):
            continue
        light = brightness(rgba[4 * i : 4 * i + 3])
        pale += alpha[i] * ((ON_LIGHT + 0.05) / (light + 0.05) < 2)
        dim += alpha[i] * ((light + 0.05) / (ON_DARK + 0.05) < 2.5)
    return (min(columns), seen[0] // LOOK, max(columns) + 1, seen[-1] // LOOK + 1), DARK if pale > dim else LIGHT


def still(data: bytes, width: int, height: int, soft: bool) -> bytes:
    """Bild einer Sendung, formatfüllend; `soft`: nach links durchsichtig auslaufend, weil dort Text steht."""
    fading = "geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*clip(1.7*X/W-0.05,0,1)'," if soft else ""
    filters = f"[0]scale={width}:{height}:force_original_aspect_ratio=increase:flags=area,crop={width}:{height}:(iw-ow)/2:(ih-oh)*0.18,format=rgba,{fading}format=gbrap,premultiply=inplace=1"
    return rounded(_ffmpeg(data, filters, "bgra", width * height * 4), width, height)


def rounded(bgra: bytes, width: int, height: int) -> bytes:
    """Rundet die Ecken ab; mpv erwartet die Farben schon mit der Deckkraft verrechnet."""
    out, r = bytearray(bgra), max(2, height // 10)
    for y in range(r):
        for x in range(r):
            cover = max(0.0, min(1.0, r + 0.5 - ((r - x - 0.5) ** 2 + (r - y - 0.5) ** 2) ** 0.5))
            for px, py in ((x, y), (width - 1 - x, y), (x, height - 1 - y), (width - 1 - x, height - 1 - y)):
                at = 4 * (py * width + px)
                out[at : at + 4] = bytes(int(v * cover) for v in out[at : at + 4])
    return bytes(out)


def tile(data: bytes, width: int, height: int) -> bytes:
    look = _ffmpeg(data, f"[0]format=gbrap,premultiply=inplace=1,scale={LOOK}:{LOOK}:flags=area,unpremultiply=inplace=1,format=rgba", "rgba", LOOK * LOOK * 4)
    (x0, y0, x1, y1), color = judge(look)
    solid = min(look[3::4]) > 250
    pad = 0 if solid else height // 9
    cut = f"crop=iw*{(x1 - x0) / LOOK}:ih*{(y1 - y0) / LOOK}:iw*{x0 / LOOK}:ih*{y0 / LOOK}"
    filters = (
        f"color=0x{bytes(color).hex()}:s={width}x{height},format=rgba[b];"
        f"[0]format=gbrap,{cut},premultiply=inplace=1,scale={width - 2 * pad}:{height - 2 * pad}:force_original_aspect_ratio=decrease:flags=area,unpremultiply=inplace=1[l];"
        "[b][l]overlay=(W-w)/2:(H-h)/2:format=gbrp"
    )
    return rounded(_ffmpeg(data, filters, "bgra", width * height * 4), width, height)


class Logos:
    """Bereitet Logos im Hintergrund vor. `get` wartet nie: Was noch fehlt, ist beim nächsten Zeichnen da."""

    def __init__(self, folder: str):
        self.folder = folder
        self.ready: dict[tuple, str] = {}
        self.asked: set[tuple] = set()
        self.jobs: queue.LifoQueue = queue.LifoQueue()
        os.makedirs(folder, exist_ok=True)
        for entry in os.scandir(folder):
            if entry.stat().st_mtime < time.time() - KEEP_S:
                os.remove(entry.path)
        for _ in range(WORKERS):
            threading.Thread(target=self._work, daemon=True).start()

    def get(self, url: str, width: int, height: int, kind: str = "logo") -> str | None:
        """`kind`: logo, karte (ganzes Bild) oder zeile (links auslaufend)."""
        key = (url, width, height, kind)
        if url and key not in self.asked:
            self.asked.add(key)
            path = os.path.join(self.folder, f"{hashlib.sha1(url.encode()).hexdigest()}-{width}x{height}{'' if kind == 'logo' else '-' + kind}")
            if os.path.exists(path):
                self.ready[key] = path
            else:
                self.jobs.put((key, path))
        return self.ready.get(key)

    def _work(self):
        while True:
            key, path = self.jobs.get()
            try:
                request = urllib.request.Request(key[0], headers={"User-Agent": "Mozilla/5.0 (Heimspiel)"})
                with urllib.request.urlopen(request, timeout=10) as answer:
                    data = answer.read(MAX_BYTES)
                part = f"{path}.{threading.get_ident()}"
                with open(part, "wb") as f:
                    f.write(tile(data, key[1], key[2]) if key[3] == "logo" else still(data, key[1], key[2], key[3] == "zeile"))
                os.replace(part, path)
                self.ready[key] = path
            except Exception:  # Ohne Logo steht das Kürzel da; beim nächsten Start neuer Versuch.
                pass
