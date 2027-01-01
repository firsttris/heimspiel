"""Radio ohne Fenster: spielt einen Sender im Hintergrund und sagt, welches Lied läuft."""
import json
import re
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

from film import APP, Awake
from konsolen import Fehler

TIMEOUT_S = 6
# Fragt so lange niemand mehr nach, ist die Radioseite weg, und das Radio geht aus.
FORGOTTEN_S = 20
COVERS = "https://api.deezer.com/search?limit=5&q="

# Die Tasten am Radio. Was keine Regel trifft, ist ein Sender für eine Gegend.
BANDS = [(name, re.compile(words, re.I)) for name, words in (
    ("kinder", r"teddy|die maus|\bkinder"),
    ("oldies", r"80s80s|\b[6-9]0(er|s)\b|\b2000(er)?\b|zet [89]0|oldie|classics$|harmony\.fm"),
    ("rock", r"rock|metal\b|radio bob|\bpunk|radio 21"),
    ("dance", r"sunshine live|beats radio|dance|house\b|techno|blackbeats|jam fm|hip-?hop|urban|bigfm|ibiza|1xtra|radio 538 (party|drops)|zet party"),
    ("schlager", r"schlager|paloma|radio b2|heimat|karneval|musikwelle|u1 tirol|bollerwagen"),
    ("klassik", r"klassi[ck]\b|classic\b|kultur|jazz|swr2|^ö1|^wdr 3|bbc radio 3|lounge|deluxe easy|absolut relax|bremen zwei|bayern 2|radio srf 2"),
    ("news", r"aktuell|info|\bnews\b|deutschlandfunk|deutschlandradio|br24|wdr 5|kontrafunk|bbc radio (4|5)|world service|\blbc\b|times radio|domradio|horeb|erf |freundesdienst|hcjb|neue hoffnung"),
    ("pop", r"1live|89\.0 rtl|absolut radio|antenne (1$|bayern)|bayern 3|deluxe|dasding|die neue|donau 3|egofm|\bffn\b|fluxfm|fritz|ffh|hr3|you fm|jump|sputnik|n-joy|ndr (2|blue)|planet radio"
            r"|energy|regenbogen|top ?40|swr3|unserding|wdr 2|fm4|hitradio|kronehit|life radio|srf (3|virus)|swiss pop|bbc radio [126]|bbc asian|538|veronica|sky radio|planeta|radio zet|rmf|radio nova|mouv|radioeins"
            r"|love|sommer|singer|country|deutschpop|xmas|weihnacht|rpr1|radio saw|bremen vier|inselradio|radio manele|sr 1"),
)]


def band_of(name: str) -> str:
    return next((band for band, pattern in BANDS if pattern.search(name)), "regional")


def plain(words: str) -> str:
    return re.sub(r"[\W_]+", "", re.sub(r"^the ", "", words.lower()))


def song_of(raw: str, station: str) -> dict | None:
    """Macht aus „Interpret - Titel“ ein Lied. Manche Sender schicken dort nur ihren Namen oder einen Spruch."""
    words = re.sub(r"\s+", " ", raw).strip(" -|*")
    if len(words) < 3:
        return None
    first, _, second = (words.partition(" - ") if " - " in words else words.partition("|"))
    a, own = plain(first), plain(station)
    if not a or a in own or own in a:
        return None
    return {"artist": first.strip(), "title": second.strip()} if second.strip() else {"artist": "", "title": first.strip()}


class Radio:
    def __init__(self, station):
        """`station`: liefert zur Kennung Name, Adresse und Kopfzeilen."""
        self.station = station
        self.lock = threading.Lock()
        self.awake = Awake()
        self.sock: socket.socket | None = None
        self.now: dict | None = None
        self.asked = 0.0
        self.songs: dict[str, dict | None] = {}

    def play(self, channel_id: str) -> dict:
        ch = self.station(channel_id)
        with self.lock:
            self.asked = time.monotonic()
            if not self.sock:
                self._start()
            # Bis der neue Sender anfängt, gehört jede Meldung noch zum alten.
            self.now = {"id": channel_id, "name": ch["name"], "ready": False, "raw": "", "error": False, "fresh": False}
            self._send("set_property", "http-header-fields", [f"{k}: {v}" for k, v in (ch.get("headers") or {}).items()])
            self._send("loadfile", ch["url"])
            self.awake.set(True)
        return self.state()

    def stop(self) -> None:
        with self.lock:
            if self.sock:
                # mpv endet, sobald diese Verbindung zu ist, auch wenn Heimspiel abstürzt.
                # close allein reicht nicht: _listen wartet noch darauf und hält sie offen.
                try:
                    self.sock.shutdown(socket.SHUT_RDWR)
                except OSError:
                    pass
                self.sock.close()
            self.sock = self.now = None
            self.awake.set(False)

    def state(self) -> dict:
        self.asked = time.monotonic()
        now = self.now
        if not now:
            return {}
        return {"id": now["id"], "ready": now["ready"], "error": now["error"], "song": self._song(now["raw"], now["name"])}

    def peek(self, channel_id: str) -> dict | None:
        """Was ein Sender gerade spielt, ohne ihn einzuschalten."""
        ch = self.station(channel_id)
        try:
            return self._song(self._title(ch["url"], ch.get("headers") or {}), ch["name"])
        except (OSError, ValueError):
            return None

    def _start(self):
        mine, theirs = socket.socketpair()
        try:
            process = subprocess.Popen(
                ["flatpak", "run", "--user", APP, "--no-config", "--no-video", "--idle=yes", "--no-terminal", "--cache=yes", "--network-timeout=10", f"--input-ipc-client=fd://{theirs.fileno()}"],
                pass_fds=[theirs.fileno()], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            )
        except OSError as e:
            mine.close()
            raise Fehler("Zum Radiohören fehlt mpv.") from e
        finally:
            theirs.close()
        self.sock = mine
        self._send("observe_property", 1, "metadata")
        threading.Thread(target=self._listen, args=(mine, process), daemon=True).start()
        threading.Thread(target=self._watch, args=(mine,), daemon=True).start()

    def _send(self, *command):
        try:
            self.sock.sendall(json.dumps({"command": command}).encode() + b"\n")
        except OSError:
            pass

    def _listen(self, sock: socket.socket, process: subprocess.Popen):
        buffer = b""
        while True:
            try:
                data = sock.recv(65536)
            except OSError:
                break
            if not data:
                break
            *lines, buffer = (buffer + data).split(b"\n")
            for text in filter(None, lines):
                self._heard(json.loads(text))
        process.wait()
        with self.lock:
            # Von selbst beendet, etwa weil mpv fehlt.
            if self.sock is sock:
                sock.close()
                self.sock = None
                self.awake.set(False)
                if self.now:
                    self.now["error"] = True

    def _heard(self, event: dict):
        now, kind = self.now, event.get("event")
        if not now:
            return
        if kind == "start-file":
            now["fresh"] = True
        elif not now["fresh"]:
            return
        elif kind == "playback-restart":
            now["ready"] = True
        elif kind == "end-file" and event.get("reason") in ("error", "eof"):
            now["error"] = True
        elif kind == "property-change" and event.get("name") == "metadata":
            about = {k.lower(): v for k, v in (event.get("data") or {}).items()}
            now["raw"] = str(about.get("icy-title") or "")

    def _watch(self, sock: socket.socket):
        while self.sock is sock:
            time.sleep(2)
            if self.sock is sock and time.monotonic() - self.asked > FORGOTTEN_S:
                self.stop()

    def _title(self, url: str, headers: dict, again: bool = True) -> str:
        request = urllib.request.Request(url, headers={"User-Agent": "Heimspiel", **headers, "Icy-MetaData": "1"})
        with urllib.request.urlopen(request, timeout=TIMEOUT_S) as r:
            every = int(r.headers.get("icy-metaint") or 0)
            if not every:
                # Eine Liste mit der eigentlichen Adresse darin.
                if again and re.search(r"mpegurl|scpls", r.headers.get("Content-Type", "")):
                    text = r.read(4096).decode(errors="replace")
                    inner = re.search(r"https?://\S+", text)
                    if inner and "#EXT-X" not in text:
                        return self._title(inner[0], headers, False)
                return ""
            if every > 1 << 18:
                return ""
            r.read(every)
            size = r.read(1)
            data = r.read(size[0] * 16) if size else b""
        found = re.search(rb"StreamTitle='(.*?)';", data)
        if not found:
            return ""
        try:
            return found[1].decode()
        except UnicodeDecodeError:
            return found[1].decode("latin-1")

    def _song(self, raw: str, station: str) -> dict | None:
        song = song_of(raw, station)
        if not song:
            return None
        if raw not in self.songs:
            if len(self.songs) > 300:
                self.songs.clear()
            self.songs[raw] = self._known(song) if song["artist"] else song
        return self.songs[raw]

    def _known(self, song: dict) -> dict:
        """Cover und richtige Schreibweise; ohne Treffer bleibt es, wie der Sender es nennt."""
        words = re.sub(r"[(\[].*?[)\]]", "", f"{song['artist']} {song['title']}")
        try:
            with urllib.request.urlopen(urllib.request.Request(COVERS + urllib.parse.quote(words), headers={"User-Agent": "Heimspiel"}), timeout=TIMEOUT_S) as r:
                found = json.load(r).get("data") or []
        except (OSError, ValueError) as e:
            print(f"Cover: {type(e).__name__}", file=sys.stderr, flush=True)
            return song
        said = plain(f"{song['artist']} {song['title']}")
        for x in found:
            artist, title = x["artist"]["name"], x.get("title_short") or x["title"]
            if plain(artist) in said and plain(title) in said:
                return {"artist": artist, "title": title, "cover": x["album"].get("cover_big")}
        return song
