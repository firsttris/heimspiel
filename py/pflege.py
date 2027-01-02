#!/usr/bin/env python3
"""Nächtliche Pflege: erst sichern, dann Player, Emulatoren und Heimspiel selbst aktualisieren und prüfen.

Läuft als eigener Dienst neben Decky. So lässt sich die alte Fassung auch dann zurückholen, wenn die neue nicht startet.
Nie während eines Spiels oder Films; Heimspiel lädt erst neu, wenn niemand eine Taste drückt.
"""
import base64
import fcntl
import glob
import hashlib
import json
import os
import re
import select
import shutil
import socket
import struct
import subprocess
import sys
import tarfile
import time
import urllib.error
import urllib.request

HOME = os.path.expanduser("~")
PLUGIN = os.path.join(HOME, "homebrew/plugins/Heimspiel")
DATA = os.path.join(HOME, "homebrew/data/Heimspiel")
STATE = os.path.join(DATA, "pflege.json")
VERSIONS = os.path.join(DATA, "fassungen")
LADEN = os.path.join(HOME, ".local/bin/laden")
HOOK = os.path.join(HOME, ".config/heimspiel/sicherung")
COMPARE = os.path.join(HOME, ".config/heimspiel/vergleich")
RELEASE = "https://api.github.com/repos/firsttris/heimspiel/releases/latest"
ARCHIVE = "heimspiel.tar.gz"
DEVTOOLS = "127.0.0.1", 8080

# Dolphin sagt ohne Fenster nichts zu seiner Version, wird also aktualisiert, aber nicht geprüft.
FLATPAKS = {"io.mpv.Mpv": True, "com.brave.Browser": True, "org.libretro.RetroArch": True, "org.azahar_emu.Azahar": True,
            "org.ppsspp.PPSSPP": True, "org.DolphinEmu.dolphin-emu": False}
APPIMAGES = ("rpcs3", "cemu", "lichii")

QUIET_S = 180
GIVE_UP_S = 20 * 3600
RETRY_S = 7 * 86400
KEEP_LOG = 30


def load(path: str, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def run(*argv: str, timeout: int = 1800) -> subprocess.CompletedProcess:
    env = {**os.environ, "DISPLAY": os.environ.get("DISPLAY", ":0"), "QT_QPA_PLATFORM": "xcb"}
    return subprocess.run(argv, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                          timeout=timeout, text=True, errors="replace")


def must(*argv: str, timeout: int = 1800) -> str:
    done = run(*argv, timeout=timeout)
    if done.returncode:
        last = [line for line in done.stdout.splitlines() if line.strip()][-1:]
        raise RuntimeError(last[0].strip()[:200] if last else f"endete mit {done.returncode}")
    return done.stdout


# Ob gerade jemand etwas benutzt

def busy() -> bool:
    for folder in glob.glob("/proc/[0-9]*"):
        try:
            with open(folder + "/cmdline", "rb") as f:
                words = f.read().split(b"\0")
        except OSError:
            continue
        if b"SteamLaunch" in words or os.path.basename(words[0]) == b"mpv":
            return True
    return False


def quiet(seconds: float) -> bool:
    """Ob so lange niemand eine Taste drückt, egal auf welchem Gerät."""
    pads = []
    for path in glob.glob("/dev/input/event*"):
        try:
            pads.append(os.open(path, os.O_RDONLY | os.O_NONBLOCK))
        except OSError:
            pass
    end = time.monotonic() + seconds
    try:
        while (left := end - time.monotonic()) > 0:
            for fd in select.select(pads, [], [], left)[0]:
                try:
                    data = os.read(fd, 24 * 64)
                except OSError:
                    pads.remove(fd)
                    continue
                if any(kind == 1 for _, _, kind, _, _ in struct.iter_unpack("llHHi", data[: len(data) // 24 * 24])):
                    return False
        return True
    finally:
        for fd in pads:
            os.close(fd)


def steam_runs() -> bool:
    try:
        socket.create_connection(DEVTOOLS, timeout=3).close()
        return True
    except OSError:
        return False


def wait_free(until: float, still: bool = False):
    """Mit `still` auch, bis niemand mehr drückt und Steam läuft: Ohne Steam ließe sich eine neue Fassung nicht prüfen."""
    while busy() or (still and not (steam_runs() and quiet(QUIET_S) and not busy())):
        if time.monotonic() > until:
            raise TimeoutError("Das Gerät war durchgehend in Benutzung")
        time.sleep(60)


# Player und Emulatoren

class Care:
    def __init__(self):
        self.state = load(STATE, {})
        for key in ("steps", "good", "bad", "pinned", "undo"):
            self.state.setdefault(key, {})
        self.state.setdefault("log", [])
        self.until = time.monotonic() + GIVE_UP_S

    def save(self):
        os.makedirs(DATA, exist_ok=True)
        with open(STATE + ".neu", "w", encoding="utf-8") as f:
            json.dump(self.state, f, ensure_ascii=False)
        os.replace(STATE + ".neu", STATE)

    def note(self, name: str, old: str, new: str, back: bool = False):
        print(name, old, "->", new, "(zurückgeholt)" if back else "", flush=True)
        self.state["log"] = [{"at": int(time.time()), "name": name, "from": old, "to": new, "back": back}, *self.state["log"]][:KEEP_LOG]

    def step(self, key: str, work):
        """Ein Schritt, der scheitert, hält die anderen nicht auf."""
        entry = self.state["steps"].setdefault(key, {})
        entry["at"] = int(time.time())
        try:
            problem = work()
        except TimeoutError as e:  # kein Fehler, morgen wieder
            print(key, e, file=sys.stderr, flush=True)
            return
        except Exception as e:
            problem = str(e) or type(e).__name__
        entry["problem"] = problem or None
        if not problem:
            entry["good"] = entry["at"]
        else:
            print(key, problem, file=sys.stderr, flush=True)
        self.save()

    def backup(self):
        if not os.access(HOOK, os.X_OK):
            self.state["backup"] = False
            return
        self.state["backup"] = True
        must(HOOK, timeout=3 * 3600)

    def compare(self) -> str | None:
        """Ob das Gerät noch so eingerichtet ist wie die anderen. Das Skript nennt jede Abweichung in einer Zeile und endet dann mit 3; 1 wäre auch ein Absturz."""
        if not os.access(COMPARE, os.X_OK):
            return None
        done = run(COMPARE, timeout=600)
        if not done.returncode:
            return None
        found = [line.strip() for line in done.stdout.splitlines() if line.strip()]
        if done.returncode != 3 or not found:
            return f"Der Vergleich ging nicht ({found[-1][:200] if found else done.returncode})"
        return ", ".join(found[:5]) + (f" und {len(found) - 5} weitere" if len(found) > 5 else "")

    @staticmethod
    def starts(*argv: str) -> bool:
        try:
            return run(*argv, "--version", timeout=40).returncode == 0
        except (OSError, subprocess.TimeoutExpired):
            return False

    def flatpaks(self) -> str | None:
        if not shutil.which("flatpak"):
            return None
        mine = set(must("flatpak", "list", "--user", "--app", "--columns=application", timeout=60).split())
        failed = []
        for app, testable in FLATPAKS.items():
            if app not in mine:
                continue
            name = app.split(".")[-1]
            wait_free(self.until)
            try:
                self.flatpak(app, name, testable)
            except (RuntimeError, subprocess.TimeoutExpired) as e:
                failed.append(f"{name}: {e}")
        return "; ".join(failed)

    def flatpak(self, app: str, name: str, testable: bool):
        commit = lambda: must("flatpak", "info", "--user", "--show-commit", app, timeout=60).strip()
        version = lambda: (re.search(r"^\s*Version:\s*(\S+)", must("env", "LC_ALL=C", "flatpak", "info", "--user", app, timeout=60), re.M) or [0, "?"])[1]

        def back(to: str, old: str):
            broken = version()
            # Ohne Netz klappt das vielleicht erst in der nächsten Nacht; bis dahin steht hier, wohin es zurückgeht.
            self.state["undo"][app] = {"from": commit(), "to": to, "version": old}
            must("flatpak", "update", "--user", "-y", "--noninteractive", f"--commit={to}", app)
            del self.state["undo"][app]
            self.note(name, broken, old, back=True)

        origin = must("flatpak", "info", "--user", "--show-origin", app, timeout=60).strip()
        latest = must("flatpak", "remote-info", "--user", "--show-commit", origin, app, timeout=120).strip()
        undo = self.state["undo"].get(app)
        if undo and commit() == undo["from"]:
            try:
                back(undo["to"], undo["version"])
            except (RuntimeError, subprocess.TimeoutExpired):
                # Vielleicht gibt es die alte Fassung nicht mehr, dafür aber eine neuere.
                if latest == undo["from"]:
                    raise
        self.state["undo"].pop(app, None)
        before, old = commit(), version()
        if latest in (before, self.state["bad"].get(app)):
            return
        worked = testable and self.starts("flatpak", "run", "--user", app)
        must("flatpak", "update", "--user", "-y", "--noninteractive", app)
        if worked and not self.starts("flatpak", "run", "--user", app):
            self.state["bad"][app] = latest
            back(before, old)
        else:
            self.note(name, old, version())

    def appimages(self) -> str | None:
        """Imageladen aktualisiert selbst; hier wird nur geprüft, ob die neue Fassung startet."""
        if not os.access(LADEN, os.X_OK):
            return None
        failed = []
        for app in json.loads(must(LADEN, "list", "--json", timeout=60)):
            key, now = app["id"], app["activeVersion"]
            if key not in APPIMAGES:
                continue
            pinned = self.state["pinned"].get(key)
            if pinned and time.time() - pinned > RETRY_S:
                must(LADEN, "version", key, now, "--unpin", timeout=120)
                del self.state["pinned"][key]
            good = self.state["good"].get(key)
            if now == good:
                continue
            wait_free(self.until)
            if self.starts(next(v["file"] for v in app["versions"] if v["version"] == now)):
                self.state["good"][key] = now
                if good:
                    self.note(app["name"], good, now)
            elif good:
                must(LADEN, "version", key, good, "--pin", timeout=1800)
                self.state["pinned"][key] = int(time.time())
                self.note(app["name"], now, good, back=True)
            else:
                failed.append(f"{app['name']} {now} startet nicht")
        return "; ".join(failed)

    # Heimspiel selbst

    def heimspiel(self) -> str | None:
        dist = os.path.join(PLUGIN, "dist")
        if not os.access(dist, os.W_OK):
            return None
        # Mitten im Ersetzen wäre es zu spät, und die neue Fassung kann nichts dafür.
        locked = [folder for folder, _, _ in os.walk(dist) if not os.access(folder, os.W_OK)]
        if locked:
            return f"Kann sich nicht aktualisieren, {locked[0]} gehört jemand anderem. Einmal einrichten.sh ausführen"
        now = installed()
        request = urllib.request.Request(RELEASE, headers={"User-Agent": "heimspiel", "Accept": "application/vnd.github+json"})
        try:
            with urllib.request.urlopen(request, timeout=30) as r:
                release = json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404:  # noch nichts veröffentlicht
                return None
            raise
        new = release["tag_name"].lstrip("v")
        if number(new) <= number(now) or self.state["bad"].get("heimspiel") == new:
            return None
        asset = next((a for a in release["assets"] if a["name"] == ARCHIVE), None)
        if not asset or not str(asset.get("digest")).startswith("sha256:"):
            return f"Fassung {new} ist unvollständig"
        fresh, kept = os.path.join(VERSIONS, "neu"), os.path.join(VERSIONS, "alt")
        shutil.rmtree(fresh, ignore_errors=True)
        os.makedirs(fresh)
        try:
            fetch(asset["browser_download_url"], asset["digest"][7:], fresh)
            wait_free(self.until, still=True)
            shutil.rmtree(kept, ignore_errors=True)
            os.makedirs(kept)
            install(PLUGIN, kept)

            def tried(source: str, version: str) -> str | None:
                try:
                    install(source, PLUGIN)
                    return reload(version)
                except Exception as e:
                    return str(e) or type(e).__name__

            problem = tried(fresh, new)
            if not problem:
                self.note("Heimspiel", now, new)
                return None
            self.state["bad"]["heimspiel"] = new
            again = tried(kept, now)
            self.note("Heimspiel", new, now, back=True)
            return f"Fassung {new} lief nicht ({problem})" + (f", die alte auch nicht ({again})" if again else "")
        finally:
            shutil.rmtree(fresh, ignore_errors=True)


def installed() -> str:
    return load(os.path.join(PLUGIN, "package.json"), {}).get("version", "0")


def number(version: str) -> tuple:
    return tuple(int(n) for n in re.findall(r"\d+", version)[:3])


def fetch(url: str, digest: str, target: str):
    archive = os.path.join(target, ARCHIVE)
    seen = hashlib.sha256()
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "heimspiel"}), timeout=60) as r, open(archive, "wb") as f:
        while block := r.read(1 << 20):
            seen.update(block)
            f.write(block)
    if seen.hexdigest() != digest:
        raise RuntimeError("Der Download ist beschädigt")
    with tarfile.open(archive) as t:
        t.extractall(target, filter="data")
    os.remove(archive)
    for name in ("dist/index.js", "dist/pflege.py", "main.py", "package.json"):
        if not os.path.isfile(os.path.join(target, name)):
            raise RuntimeError(f"Im Download fehlt {name}")


def install(source: str, target: str):
    """Ersetzt Datei für Datei: Der Plugin-Ordner selbst gehört root, umbenennen ginge dort nicht."""
    a, b = os.path.join(source, "dist"), os.path.join(target, "dist")
    wanted = set()
    for folder, _, names in os.walk(a):
        inside = os.path.relpath(folder, a)
        os.makedirs(os.path.join(b, inside), exist_ok=True)
        for name in names:
            path = os.path.normpath(os.path.join(inside, name))
            wanted.add(path)
            shutil.copyfile(os.path.join(a, path), os.path.join(b, path) + ".neu")
            os.replace(os.path.join(b, path) + ".neu", os.path.join(b, path))
    for folder, _, names in os.walk(b):
        for name in names:
            path = os.path.join(folder, name)
            if os.path.relpath(path, b) not in wanted:
                os.remove(path)
    for name in ("main.py", "package.json"):
        shutil.copyfile(os.path.join(source, name), os.path.join(target, name))


# Steams Entwicklerschnittstelle: darüber lädt Decky das Plugin neu

def evaluate(expression: str, timeout: float = 60):
    host, port = DEVTOOLS
    with urllib.request.urlopen(f"http://{host}:{port}/json", timeout=10) as r:
        page = next((p for p in json.load(r) if p["title"] == "SharedJSContext"), None)
    if not page:
        raise RuntimeError("Steam läuft nicht")
    path = page["webSocketDebuggerUrl"].split("/", 3)[3]
    with socket.create_connection((host, port), timeout=timeout) as s:
        key = base64.b64encode(os.urandom(16)).decode()
        s.sendall(f"GET /{path} HTTP/1.1\r\nHost: {host}:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                  f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n".encode())
        f = s.makefile("rb")
        if b" 101 " not in f.readline():
            raise RuntimeError("Steam lässt keine Verbindung zu")
        while f.readline().strip():
            pass
        body = json.dumps({"id": 1, "method": "Runtime.evaluate",
                           "params": {"expression": expression, "awaitPromise": True, "returnByValue": True}}).encode()
        mask = os.urandom(4)
        s.sendall(b"\x81" + bytes([0x80 | 126]) + struct.pack(">H", len(body)) + mask + bytes(c ^ mask[i % 4] for i, c in enumerate(body)))
        text = b""
        while True:
            first, size = f.read(2)
            size &= 127
            if size > 125:
                size = int.from_bytes(f.read(2 if size == 126 else 8), "big")
            text += f.read(size)
            if not first & 0x80:
                continue
            message, text = (json.loads(text) if first & 15 in (0, 1) else {}), b""
            if message.get("id") == 1:
                result = message["result"]
                if "exceptionDetails" in result:
                    raise RuntimeError((result["exceptionDetails"].get("exception") or {}).get("description", "Fehler")[:200])
                return result["result"].get("value")


def reload(version: str) -> str | None:
    """Lädt das Plugin neu. Gibt zurück, was danach nicht stimmt: Oberfläche, Hintergrunddienst oder Startseite."""
    return evaluate("""(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const version = %s;
      window.heimspiel = undefined;
      await DeckyBackend.callable("loader/reload_plugin")("Heimspiel");
      await wait(1500);
      await DeckyPluginLoader.importPlugin("Heimspiel", version, 1, true, 15000);
      for (let i = 0; i < 20 && !window.heimspiel; i++) await wait(500);
      if (window.heimspiel?.version !== version) return "die Oberfläche lädt nicht";
      const answer = await Promise.race([DeckyBackend.callable("loader/call_plugin_method")("Heimspiel", "version"), wait(15000)]).catch(() => null);
      if (answer !== version) return "der Hintergrunddienst antwortet nicht";
      await wait(5000);
      return window.heimspiel.error ? "die Seite stürzt ab: " + window.heimspiel.error : null;
    })()""" % json.dumps(version))


def main():
    os.makedirs(DATA, exist_ok=True)
    lock = open(os.path.join(DATA, "pflege.lock"), "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        sys.exit("Die Pflege läuft schon")
    care = Care()
    try:
        wait_free(care.until)
        care.step("sicherung", care.backup)
        care.step("programme", care.flatpaks)
        care.step("emulatoren", care.appimages)
        # Vor Heimspiel: Das wartet unter Umständen stundenlang, bis niemand mehr etwas benutzt.
        care.step("vergleich", care.compare)
        care.step("heimspiel", care.heimspiel)
        care.state["at"] = int(time.time())
    except TimeoutError as e:
        print(e, file=sys.stderr)
    finally:
        care.save()


if __name__ == "__main__":
    main()
