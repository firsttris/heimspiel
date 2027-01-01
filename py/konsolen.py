"""Liest Konsolen und Spiele aus ES-DE. Ändert dort nichts: ES-DE bleibt die Quelle."""
import glob
import json
import os
import random
import re
import shlex
import shutil
import struct
import subprocess
import sys
import threading
import unicodedata
import xml.etree.ElementTree as ET
from datetime import datetime

ARCADE = {"arcade", "mame", "mame-advmame", "fbneo", "fba", "cps", "cps1", "cps2", "cps3", "neogeo", "consolearcade"}
RATIO_SAMPLES = 15
EDITION = re.compile(r"(remastered|remaster|hd|goty|gameoftheyearedition|definitiveedition|enhancededition|completeedition|specialedition|directorscut)$")
# So lange nach dem Druck auf „Spielen“ beginnt der Emulator frühestens, damit man das Ladebild sieht.
HOLD_S = 1.8


class Fehler(Exception):
    """Ein Fehler, den man so anzeigen kann."""


def xml_root(path: str) -> ET.Element:
    """ES-DE schreibt mehrere Wurzeln in eine Datei; darum eine eigene darum."""
    with open(path, encoding="utf-8", errors="replace") as f:
        text = re.sub(r"<\?xml.*?\?>", "", f.read(), count=1)
    return ET.fromstring(f"<r>{text}</r>")


def read_json(path: str, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def bare(name: str) -> str:
    """Name ohne Zeichen, Klammern und Ausgabe: „God of War III Remastered“ und „God of War III“ sind dasselbe Spiel."""
    plain = re.sub(r"[\W_]+", "", re.sub(r"\([^)]*\)|\[[^\]]*\]", "", name).replace("&", " and ").lower())
    return EDITION.sub("", plain) or plain


def words(name: str) -> str:
    """Zum Suchen: nur Buchstaben und Ziffern, ohne Akzente, Wörter durch Leerzeichen getrennt. Wie `words` in search.ts."""
    plain = "".join(c for c in unicodedata.normalize("NFD", name.casefold()) if not unicodedata.combining(c))
    return " ".join(re.findall(r"[^\W_]+", re.sub(r"['’]", "", plain)))


def rank(name: str, wanted: str) -> int | None:
    """0: Name beginnt so, 1: alle Wörter kommen als Wortanfang vor, 2: steht mittendrin. Wie `rank` in search.ts."""
    if name.startswith(wanted) or name.replace(" ", "").startswith(wanted.replace(" ", "")):
        return 0
    if all(f" {w}" in f" {name}" for w in wanted.split()):
        return 1
    return 2 if len(wanted) > 2 and wanted.replace(" ", "") in name.replace(" ", "") else None


def stamp(text: str | None) -> int:
    try:
        return int(datetime.strptime(text or "", "%Y%m%dT%H%M%S").timestamp())
    except (ValueError, OverflowError):
        return 0


class Konsolen:
    def __init__(self, home: str, runtime: str, settings: str):
        self.home, self.runtime = home, runtime
        self.esde = os.path.join(home, "ES-DE")
        self.favorites_file = os.path.join(settings, "konsolen-favoriten.json")
        self.played_file = os.path.join(settings, "konsolen-gespielt.json")
        self.lock = threading.RLock()
        self._rules = self._settings = None
        self._systems: dict = {}
        self._ratios: dict = {}
        self._games: dict = {}
        self._folders: dict = {}
        self._complete = False

    # ---------- ES-DE selbst ----------
    def appimage(self) -> str | None:
        for folder in ("AppImages", "Applications", ".local/bin", "bin"):
            for pattern in ("esde*.appimage", "es-de*.appimage", "emulationstation-de*.appimage"):
                hits = [p for p in glob.glob(os.path.join(self.home, folder, "*")) if re.fullmatch(pattern.replace(".", r"\.").replace("*", ".*"), os.path.basename(p), re.I)]
                if hits:
                    return sorted(hits)[-1]
            # Imageladen gibt jedem Programm einen eigenen Ordner und benennt die Datei nach der Fassung.
            own = [p for name in ("esde", "es-de") for p in glob.glob(os.path.join(self.home, folder, name, "*")) if p.lower().endswith(".appimage")]
            if own:
                return max(own, key=os.path.getmtime)
        return None

    def resources(self) -> str:
        """Ordner mit ES-DEs mitgelieferten Regeln, bei einem AppImage einmal je Version ausgepackt."""
        for fixed in ("/usr/share/es-de/resources", "/usr/local/share/es-de/resources"):
            if os.path.isdir(fixed):
                return fixed
        image = self.appimage()
        if not image:
            raise Fehler("ES-DE wurde nicht gefunden")
        info = os.stat(image)
        target = os.path.join(self.runtime, f"esde-{int(info.st_mtime)}-{info.st_size}")
        if not os.path.isdir(target):
            os.makedirs(self.runtime, exist_ok=True)
            for old in glob.glob(os.path.join(self.runtime, "esde-*")):
                shutil.rmtree(old, ignore_errors=True)
            work = target + ".neu"
            os.makedirs(work)
            env = {"HOME": self.home, "PATH": "/usr/bin:/bin"}
            for part in ("systems/linux/*", "MAME/*"):
                subprocess.run([image, "--appimage-extract", f"usr/share/es-de/resources/{part}"], cwd=work, env=env, capture_output=True, timeout=60)
            os.replace(work, target)
        for root in ("squashfs-root", "AppDir"):
            path = os.path.join(target, root, "usr/share/es-de/resources")
            if os.path.isdir(path):
                return path
        shutil.rmtree(target, ignore_errors=True)
        raise Fehler("ES-DEs Startregeln ließen sich nicht lesen")

    def settings(self) -> dict:
        path = os.path.join(self.esde, "settings/es_settings.xml")
        if not os.path.exists(path):
            raise Fehler("ES-DE ist hier noch nicht eingerichtet")
        out = {e.get("name"): e.get("value") for e in xml_root(path)}
        expand = lambda p, default: os.path.expanduser((p or default).replace("%ESPATH%", "").replace("~", self.home, 1)).rstrip("/")
        return {
            "roms": expand(out.get("ROMDirectory"), f"{self.home}/ROMs"),
            "media": expand(out.get("MediaDirectory"), f"{self.esde}/downloaded_media"),
            "theme": os.path.join(self.esde, "themes", out.get("Theme") or ""),
            "collections": [c for c in (out.get("CollectionSystemsCustom") or "").split(",") if c],
        }

    def load(self):
        """Regeln einlesen; eigene Systeme und Regeln gehen vor."""
        with self.lock:
            self._settings = self.settings()
            if self._rules:
                return
            res = self.resources()
            systems: dict = {}
            find: dict = {}
            for path in (f"{res}/systems/linux/es_systems.xml", f"{self.esde}/custom_systems/es_systems.xml"):
                if os.path.exists(path):
                    for s in xml_root(path).iter("system"):
                        systems[s.findtext("name")] = {
                            "name": s.findtext("name"),
                            "label": s.findtext("fullname") or s.findtext("name"),
                            "path": s.findtext("path") or "",
                            "ext": set((s.findtext("extension") or "").split()),
                            "commands": [(c.get("label") or "", c.text or "") for c in s.findall("command")],
                            "theme": s.findtext("theme") or s.findtext("name"),
                        }
            for path in (f"{res}/systems/linux/es_find_rules.xml", f"{self.esde}/custom_systems/es_find_rules.xml"):
                if os.path.exists(path):
                    for kind in ("emulator", "core"):
                        for e in xml_root(path).iter(kind):
                            find[kind, e.get("name")] = [(r.get("type"), [x.text or "" for x in r.findall("entry")]) for r in e.findall("rule")]
            read = lambda name, tag: {e.text for e in xml_root(f"{res}/MAME/{name}.xml").iter(tag)} if os.path.exists(f"{res}/MAME/{name}.xml") else set()
            self._no_games = read("mamebioses", "bios") | read("mamedevices", "device")
            names = f"{res}/MAME/mamenames.xml"
            self._mame = {g.findtext("mamename"): g.findtext("realname") for g in xml_root(names).iter("game")} if os.path.exists(names) else {}
            self._systems, self._rules = systems, find

    # ---------- Spiele ----------
    def _scan(self, system: dict, root: str) -> list[str]:
        """Dateien wie ES-DE sie findet: passende Endung; ein Ordner mit passender Endung ist selbst ein Spiel."""
        found = []

        def walk(folder: str):
            try:
                items = sorted(os.scandir(folder), key=lambda e: e.name)
            except OSError:
                return
            if any(e.name == "noload.txt" for e in items):
                return
            for e in items:
                ext = os.path.splitext(e.name)[1] or "."
                if ext in system["ext"]:
                    path = os.path.relpath(e.path, root)
                    found.append(path)
                    if e.is_dir():
                        self._folders[system["name"], os.path.splitext(path)[0]] = path
                elif e.is_dir():
                    walk(e.path)

        walk(root)
        if system["name"] in ARCADE:
            found = [f for f in found if os.path.splitext(os.path.basename(f))[0] not in self._no_games]
        return found

    def _load_games(self, name: str) -> dict:
        system = self._systems.get(name)
        if not system:
            raise Fehler(f"Unbekannte Konsole {name}")
        root = system["path"].replace("%ROMPATH%", self._settings["roms"])
        listing = os.path.join(self.esde, "gamelists", name, "gamelist.xml")
        meta, default = {}, None
        try:
            xml = xml_root(listing) if os.path.exists(listing) else None
        except (OSError, ET.ParseError) as e:
            # Halb geschrieben oder mit einem Zeichen, das dort nicht hingehört: Die Spiele heißen dann wie ihre Dateien, und die übrigen Konsolen bleiben da.
            print(f"Spieleliste {name}: {e}", file=sys.stderr, flush=True)
            xml = None
        if xml is not None:
            default = xml.findtext("alternativeEmulator/label")
            for g in xml.iter("game"):
                meta[os.path.normpath(g.findtext("path") or "")] = g
        games = {}
        for path in self._scan(system, root):
            g = meta.get(os.path.normpath(path))
            if g is not None and g.findtext("hidden") == "true":
                continue
            stem = os.path.splitext(os.path.basename(path))[0]
            games[path] = {
                "name": (g.findtext("name") if g is not None else None) or (self._mame.get(stem) if name in ARCADE else None) or stem,
                "meta": g,
            }
        return {"root": root, "games": games, "default": default}

    def _system_games(self, name: str, fresh: bool = False) -> dict:
        with self.lock:
            if fresh or not self._rules:
                self.load()
            if fresh or name not in self._games:
                self._games[name] = self._load_games(name)
            return self._games[name]

    def _ratio(self, system: str) -> float:
        """Übliches Seitenverhältnis der Cover, aus ein paar Bildern gelesen."""
        if system in self._ratios:
            return self._ratios[system]
        ratios = []
        try:
            for e in os.scandir(os.path.join(self._settings["media"], system, "covers")):
                if e.name.endswith(".png"):
                    with open(e.path, "rb") as f:
                        width, height = struct.unpack(">II", f.read(24)[16:24])
                    ratios.append(width / height)
                    if len(ratios) == RATIO_SAMPLES:
                        break
        except (OSError, struct.error, ZeroDivisionError):
            pass
        ratio = sorted(ratios)[len(ratios) // 2] if ratios else 2 / 3
        self._ratios[system] = min(1.6, max(0.6, round(ratio, 2)))
        return self._ratios[system]

    def _about(self, theme: str) -> dict:
        """Beschreibung, Baujahr und Farbe der Konsole, falls das ES-DE-Theme sie mitbringt."""
        path = os.path.join(self._settings["theme"], "system/metadata", f"{theme}.xml")
        try:
            root = xml_root(path)
        except (OSError, ET.ParseError):
            return {}
        find = lambda tag: root.findtext(f"theme/variables/{tag}")
        german = next((l.findtext("variables/systemDescription") for l in root.iter("language") if l.get("name") == "de_DE"), None)
        color = find("systemColor") or ""
        return {
            "text": (german or find("systemDescription") or "").strip(),
            "year": find("systemReleaseYear"),
            "maker": find("systemManufacturer"),
            "color": f"#{color[:6]}" if re.fullmatch(r"[0-9a-fA-F]{6,8}", color) else None,
        }

    def _collection(self, name: str) -> list[tuple[str, str]]:
        """Spiele einer eigenen Sammlung als (Konsole, Pfad)."""
        roots = {s["path"].replace("%ROMPATH%", self._settings["roms"]): n for n, s in self._systems.items()}
        out = []
        try:
            with open(os.path.join(self.esde, "collections", f"custom-{name}.cfg"), encoding="utf-8") as f:
                lines = f.read().splitlines()
        except OSError:
            return out
        for line in lines:
            path = line.strip().replace("%ROMPATH%", self._settings["roms"])
            root = next((r for r in roots if path.startswith(r + "/")), None)
            if root:
                out.append((roots[root], os.path.relpath(path, root)))
        return out

    def consoles(self) -> list:
        self.load()
        if not os.path.isdir(self._settings["roms"]):
            raise Fehler("Der Spieleordner von ES-DE ist nicht erreichbar. Ist der Server an?")
        out = []
        for name, s in self._systems.items():
            if not os.path.isdir(s["path"].replace("%ROMPATH%", self._settings["roms"])):
                continue
            count = len(self._system_games(name, fresh=True)["games"])
            if count:
                out.append({"id": name, "label": s["label"], "count": count, "ratio": self._ratio(name), "art": s["theme"], **self._about(s["theme"])})
        for name in self._settings["collections"]:
            systems = [g["system"] for g in self.games(f"sammlung:{name}")]
            if systems:
                # Sieht aus wie die Konsole, von der die meisten Spiele stammen
                like = max(set(systems), key=systems.count)
                theme = self._systems[like]["theme"]
                out.append({"id": f"sammlung:{name}", "label": name, "count": len(systems), "ratio": self._ratio(like), "art": theme, "color": self._about(theme).get("color"), "group": True})
        self._complete = True
        return sorted(out, key=lambda c: c["label"].lower())

    def mine(self) -> list:
        """Zuletzt gespielte Spiele und Favoriten aller Konsolen."""
        if not self._complete:
            self.consoles()
        return [g for name in list(self._games) for g in self.games(name) if "last" in g or "favorite" in g]

    def games(self, console: str) -> list:
        with self.lock:
            if console.startswith("sammlung:"):
                if not self._rules:
                    self.load()
                wanted = [(s, p) for s, p in self._collection(console.partition(":")[2]) if p in self._system_games(s)["games"]]
            else:
                wanted = [(console, p) for p in self._system_games(console)["games"]]
            return self._entries(wanted)

    def _entries(self, wanted: list[tuple[str, str]]) -> list:
        favorites, played = read_json(self.favorites_file, {}), read_json(self.played_file, {})
        out = []
        for system, path in wanted:
            game = self._system_games(system)["games"][path]
            g, key = game["meta"], f"{system}/{path}"
            text = g.findtext if g is not None else lambda _tag: None
            entry = {"system": system, "path": path, "name": game["name"]}
            if favorites.get(key, text("favorite") == "true"):
                entry["favorite"] = True
            last = max(stamp(text("lastplayed")), (played.get(key) or {}).get("last", 0))
            if last:
                entry["last"] = last
            try:
                rating = round(float(text("rating") or 0) * 100)
            except ValueError:
                rating = 0
            if 0 < rating <= 100:
                entry["rating"] = rating
            if re.match(r"(19|20)\d\d", released := text("releasedate") or ""):
                entry["year"] = released[:4]
            out.append(entry)
        return out

    def search(self, text: str, most: int = 200) -> dict:
        """Spiele aller Konsolen, die zum Suchwort passen, die besten zuerst."""
        if not self._complete:
            self.consoles()
        wanted = words(text)
        if not wanted:
            return {"games": [], "count": 0}
        with self.lock:
            hits = []
            for system, data in self._games.items():
                if "words" not in data:
                    data["words"] = [(words(g["name"]), path) for path, g in data["games"].items()]
                hits += [(r, name, system, path) for name, path in data["words"] if (r := rank(name, wanted)) is not None]
            hits.sort()
            return {"games": self._entries([(system, path) for _, _, system, path in hits[:most]]), "count": len(hits)}

    def same(self, name: str) -> dict | None:
        """Dasselbe Spiel auf einer Konsole, am liebsten mit Beschreibung und Video."""
        if not self._complete:
            self.consoles()
        wanted = bare(name)
        if not wanted:
            return None
        best, points = None, 0
        for system, data in list(self._games.items()):
            for path, game in data["games"].items():
                if bare(game["name"]) != wanted or game["meta"] is None:
                    continue
                stem = os.path.splitext(path)[0]
                score = 4 * bool(game["meta"].findtext("desc")) + 2 * bool(self.media(system, "videos", stem)) + bool(self.media(system, "fanart", stem))
                if score > points:
                    best, points = {"system": system, "path": path, "name": game["name"], "console": self._systems[system]["label"]}, score
        return best

    def scenes(self, console: str, count: int = 6) -> list:
        """Spiele, deren Bilder die Konsole im Hintergrund zeigen: zuletzt gespielte, Favoriten, dann querbeet."""
        found = self.games(console)
        liked = sorted((g for g in found if "last" in g or "favorite" in g), key=lambda g: -g.get("last", 0))
        rest = [g for g in found if g not in liked] if len(liked) < count else []
        random.shuffle(rest)
        out = []
        for g in (liked + rest)[:40]:
            if self.media(g["system"], "fanart", os.path.splitext(g["path"])[0]):
                out.append({"system": g["system"], "path": g["path"], "name": g["name"]})
                if len(out) == count:
                    break
        return out

    def _game(self, system: str, path: str) -> tuple[dict, dict]:
        data = self._system_games(system)
        game = data["games"].get(path)
        if not game:
            raise Fehler("Das Spiel ist nicht mehr da")
        return data, game

    def details(self, system: str, path: str) -> dict:
        data, game = self._game(system, path)
        g = game["meta"]
        text = (lambda tag: (g.findtext(tag) or "").strip()) if g is not None else lambda _tag: ""
        label, _ = self._command(system, data, game)
        return {
            "text": text("desc"), "developer": text("developer"), "publisher": text("publisher"),
            "genre": text("genre"), "players": text("players"), "release": stamp(text("releasedate")) and text("releasedate")[:8],
            "rating": float(text("rating") or 0), "emulator": label,
            "seconds": (read_json(self.played_file, {}).get(f"{system}/{path}") or {}).get("seconds", 0),
            "media": [k for k in ("videos", "fanart", "screenshots", "titlescreens", "backcovers", "physicalmedia") if self.media(system, k, os.path.splitext(path)[0])],
        }

    def media(self, system: str, kind: str, stem: str) -> str | None:
        self._settings = self._settings or self.settings()
        found = self._media(system, kind, self._folders.get((system, stem)) or stem) or self._media(system, kind, stem)
        if found or system in self._games:
            return found
        # Ob ein Ordner das Spiel ist, zeigt sich erst beim Lesen der Konsole.
        self._system_games(system)
        folder = self._folders.get((system, stem))
        return self._media(system, kind, folder) if folder else None

    def _media(self, system: str, kind: str, name: str) -> str | None:
        """ES-DE benennt Bilder nach der Datei ohne Endung, bei einem Ordner nach dem ganzen Namen."""
        base = os.path.realpath(self._settings["media"])
        want = os.path.normpath(os.path.join(self._settings["media"], system, kind, name))
        for ext in (".mp4", ".mkv", ".webm", ".avi") if kind == "videos" else (".png", ".jpg", ".webp", ".jpeg"):
            if os.path.isfile(want + ext) and os.path.realpath(want + ext).startswith(base + "/"):
                return want + ext
        return None

    def art(self, theme: str, kind: str = "systemart", ending: str = "webp") -> str | None:
        if not re.fullmatch(r"[\w-]+", theme):
            return None
        self._settings = self._settings or self.settings()
        path = os.path.join(self._settings["theme"], "system", kind, f"{theme}.{ending}")
        return path if os.path.isfile(path) else None

    def set_favorite(self, system: str, path: str, on: bool):
        """Merkt Heimspiel sich selbst; ES-DE schreibt seine Listen beim Beenden neu."""
        with self.lock:
            favorites = read_json(self.favorites_file, {})
            favorites[f"{system}/{path}"] = on
            os.makedirs(os.path.dirname(self.favorites_file), exist_ok=True)
            with open(self.favorites_file + ".neu", "w", encoding="utf-8") as f:
                json.dump(favorites, f, ensure_ascii=False)
            os.replace(self.favorites_file + ".neu", self.favorites_file)

    # ---------- Starten ----------
    def _command(self, system: str, data: dict, game: dict) -> tuple[str, str]:
        commands = self._systems[system]["commands"]
        own = game["meta"].findtext("altemulator") if game["meta"] is not None else None
        for label in (own, data["default"]):
            for c in commands:
                if label and c[0] == label:
                    return c
        if not commands:
            raise Fehler("Für diese Konsole ist kein Emulator eingetragen")
        return commands[0]

    def _find(self, kind: str, name: str, file: str = "") -> str:
        for rule, entries in self._rules.get((kind, name), []):
            for entry in entries:
                if rule == "systempath":
                    dirs = f"{self.home}/.local/bin:/usr/local/bin:/usr/bin:/bin:/var/lib/flatpak/exports/bin:{self.home}/.local/share/flatpak/exports/bin"
                    hit = shutil.which(entry, path=dirs)
                    if hit:
                        return hit
                elif rule in ("staticpath", "corepath"):
                    pattern = re.sub(r"^~", self.home, entry)
                    hits = sorted(glob.glob(os.path.join(pattern, file) if file else pattern))
                    if hits:
                        return hits[0]
        raise Fehler(f"{file or name} ist nicht installiert")

    def launch(self, system: str, path: str) -> dict:
        """Der Startbefehl, wie ES-DE ihn ausführen würde, fertig aufgelöst."""
        data, game = self._game(system, path)
        rom = os.path.join(data["root"], path)
        if not os.path.exists(rom):
            raise Fehler("Die Spieldatei ist nicht erreichbar. Ist der Server an?")
        inner = os.path.join(rom, os.path.basename(rom))
        if os.path.isdir(rom) and os.path.isfile(inner):
            rom = inner
        folder, file = os.path.split(rom)
        stem = os.path.splitext(file)[0]
        values = {"%ROM%": rom, "%ROMRAW%": rom, "%BASENAME%": stem, "%FILENAME%": file, "%GAMEDIR%": folder, "%GAMEDIRRAW%": folder, "%ROMPATH%": self._settings["roms"]}

        def fill(text: str) -> str:
            for key, value in values.items():
                text = text.replace(key, value)
            return text

        label, command = self._command(system, data, game)
        argv, env, cwd = [], {}, self.home
        for token in shlex.split(command):
            if token.startswith("%STARTDIR%="):
                cwd = fill(token.partition("=")[2])
                continue
            if token.startswith("%INJECT%="):
                extra = os.path.join(folder, fill(token.partition("=")[2]))
                if os.path.isfile(extra):
                    with open(extra, encoding="utf-8") as f:
                        for part in shlex.split(f.read(4096)):
                            if not argv and re.match(r"\w+=", part):
                                env.update([part.split("=", 1)])
                            else:
                                argv.append(part)
                continue
            if m := re.fullmatch(r"%(?:EMULATOR|PRECOMMAND)_([^%]+)%", token):
                argv.append(self._find("emulator", m[1]))
                continue
            if m := re.fullmatch(r"%CORE_([^%]+)%/(.+)", token):
                argv.append(self._find("core", m[1], m[2]))
                continue
            left = re.sub("|".join(map(re.escape, values)), "", token)
            if re.search(r"%[A-Z0-9_]+%", left):
                raise Fehler(f"„{label}“ lässt sich nur aus ES-DE starten")
            if not argv and re.match(r"[A-Z_][A-Z0-9_]*=", token):
                env.update([fill(token).split("=", 1)])
            else:
                argv.append(fill(token))
        return {"argv": argv, "env": env, "cwd": cwd if os.path.isdir(cwd) else self.home, "key": f"{system}/{path}", "played": self.played_file, "hold": HOLD_S}
