"""Verbindet Heimspiel mit Laufzeit: Spieleliste, Bilder, Store-Angaben und Installieren."""
import asyncio
import base64
import glob
import html
import http.client
import json
import os
import re
import shlex
import shutil
import signal
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import decky

sys.path.insert(0, os.path.join(decky.DECKY_PLUGIN_DIR, "dist"))
import ladenstil  # noqa: E402

HOME = decky.DECKY_USER_HOME
LAUFZEIT = os.path.join(HOME, ".local/bin/laufzeit")
DATA = os.path.join(HOME, ".local/share/com.tristan.laufzeit")
CONFIG = os.path.join(HOME, ".config/com.tristan.laufzeit/config.json")
STORES = os.path.join(DATA, "stores")
RUNTIME = decky.DECKY_PLUGIN_RUNTIME_DIR
INSTALL = os.path.join(RUNTIME, "install.json")
LOG = os.path.join(RUNTIME, "install.log")
LIBRARY = os.path.join(RUNTIME, "bibliothek.json")
LIBRARY_MAX_AGE_S = 3600
CONSOLES = os.path.join(RUNTIME, "konsolen.json")
MINE = os.path.join(RUNTIME, "konsolen-meine.json")
START = os.path.join(RUNTIME, "start.json")
CREATED = os.path.join(decky.DECKY_PLUGIN_SETTINGS_DIR, "eintraege.json")
CARE = os.path.join(RUNTIME, "pflege.json")
CARE_SETTINGS = os.path.join(decky.DECKY_PLUGIN_SETTINGS_DIR, "pflege.json")
MENU_DONE = os.path.join(decky.DECKY_PLUGIN_SETTINGS_DIR, "startmenue.json")
MENU_ENTRY = """[Desktop Entry]
Type=Application
Name=Heimspiel
Comment=Spiele, Filme und Fernsehen im Vollbild
Exec={steam} steam://open/bigpicture
Icon={icon}
Terminal=false
Categories=Game;
"""
LOGO = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#0b0b0d"/>'
    '<path d="M6 15 16 7l10 8M9 13.500V25h14V13.500" fill="none" stroke="#ff6a1f" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>'
    '<path d="m13.500 15.500 6 3.500-6 3.500z" fill="#ff6a1f"/></svg>\n'
)
CARE_UNIT = "heimspiel-pflege"
# Nachts; war das Gerät da aus, gleich nach dem nächsten Einschalten.
CARE_UNITS = {
    "service": f"""[Unit]
Description=Heimspiel: sichern, aktualisieren, prüfen

[Service]
Type=oneshot
Nice=10
IOSchedulingClass=idle
ExecStart=/usr/bin/python3 -I "{os.path.join(decky.DECKY_PLUGIN_DIR, "dist/pflege.py")}"
""",
    "timer": """[Unit]
Description=Heimspiel: nächtliche Pflege

[Timer]
OnCalendar=*-*-* 04:40
RandomizedDelaySec=20m
Persistent=true

[Install]
WantedBy=timers.target
""",
}
BACKUP_LATE_S = 4 * 86400
# Adressen kommen auch aus fremden Listen: mit Leerzeichen, Umlauten oder Tippfehlern darin melden sie sich nicht als OSError.
NOT_FETCHED = (OSError, ValueError, http.client.HTTPException)
ANSI = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")


def env() -> dict:
    # Eigene Umgebung: die von Decky zeigt auf mitgelieferte Bibliotheken, mit denen Laufzeit nicht startet.
    uid = os.getuid()
    # Auf dem Desktop lässt die Anzeige nur Programme mit ihrem Schlüssel zu; im Game Mode gibt es keinen.
    keys = sorted(glob.glob(f"/run/user/{uid}/xauth_*"), key=os.path.getmtime)
    return {
        **({"XAUTHORITY": keys[-1]} if keys else {}),
        "HOME": HOME,
        "USER": decky.DECKY_USER,
        "PATH": f"{HOME}/.local/bin:/usr/local/bin:/usr/bin:/bin",
        "LANG": "de_DE.UTF-8",
        "DISPLAY": os.environ.get("DISPLAY", ":0"),
        "XDG_RUNTIME_DIR": f"/run/user/{uid}",
        "DBUS_SESSION_BUS_ADDRESS": f"unix:path=/run/user/{uid}/bus",
    }


def cli(*args: str, timeout: int = 30):
    # Dateien statt Leitungen: Ein Hilfsprozess des AppImages hält sie nach der Antwort noch sechs Sekunden offen.
    with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
        run = subprocess.run([LAUFZEIT, *args, "--json"], env=env(), stdin=subprocess.DEVNULL, stdout=out, stderr=err, timeout=timeout)
        out.seek(0)
        err.seek(0)
        if run.returncode != 0:
            raise RuntimeError(err.read().decode(errors="replace").strip()[-300:] or f"Laufzeit endete mit {run.returncode}")
        return json.load(out)


def read_json(path: str, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def write_json(path: str, value):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    # Je Helfer eine eigene Zwischendatei: Die Oberfläche fragt manches zugleich.
    work = f"{path}.tmp-{threading.get_ident()}"
    with open(work, "w", encoding="utf-8") as f:
        json.dump(value, f)
    os.replace(work, path)


def systemctl(*args: str):
    done = subprocess.run(["systemctl", "--user", *args], env=env(), capture_output=True, text=True, timeout=30)
    if done.returncode:
        raise RuntimeError(done.stderr.strip()[-200:])


def care_setup():
    """Richtet den nächtlichen Dienst ein oder schaltet ihn ab, je nach Einstellung."""
    folder = os.path.join(HOME, ".config/systemd/user")
    on = read_json(CARE_SETTINGS, {}).get("on", True)
    changed = False
    os.makedirs(folder, exist_ok=True)
    for kind, text in CARE_UNITS.items():
        path = os.path.join(folder, f"{CARE_UNIT}.{kind}")
        try:
            with open(path, encoding="utf-8") as f:
                same = f.read() == text
        except OSError:
            same = False
        if not same:
            changed = True
            with open(path, "w", encoding="utf-8") as f:
                f.write(text)
    if changed:
        systemctl("daemon-reload")
    systemctl("enable" if on else "disable", "--now", f"{CARE_UNIT}.timer")


def menu_setup():
    """Legt Heimspiel ins Startmenü und einmal auf den Desktop. Wer es dort löscht, bekommt es nicht wieder."""
    data = os.path.join(HOME, ".local/share")
    icon = os.path.join(data, "icons/hicolor/scalable/apps/heimspiel.svg")
    entry = os.path.join(data, "applications/heimspiel.desktop")
    steam = shutil.which("bazzite-steam", path="/usr/bin") or "steam"
    for path, text in ((icon, LOGO), (entry, MENU_ENTRY.format(steam=steam, icon=icon))):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)
    # Ohne Ausführungsrecht fragt KDE vor jedem Start nach.
    os.chmod(entry, 0o755)
    if os.path.exists(MENU_DONE):
        return
    asked = subprocess.run(["xdg-user-dir", "DESKTOP"], env=env(), capture_output=True, text=True, timeout=10)
    desktop = asked.stdout.strip()
    link = os.path.join(desktop, "heimspiel.desktop")
    # Ohne eigenen Ordner nennt xdg-user-dir das Heimatverzeichnis.
    if os.path.isdir(desktop) and not os.path.samefile(desktop, HOME) and not os.path.lexists(link):
        os.symlink(entry, link)
    write_json(MENU_DONE, {"at": time.time()})


def care_state() -> dict:
    """Stand der Pflege, dazu in `problems`, was jemand wissen muss."""
    state = read_json(CARE, {})
    steps = state.get("steps", {})
    problems = []
    backup = steps.get("sicherung", {})
    unit = subprocess.run(["systemctl", "--user", "is-active", f"{CARE_UNIT}.service"], env=env(), capture_output=True, text=True, timeout=10)
    active = unit.stdout.strip() in ("active", "activating")
    if state.get("backup") and backup.get("problem") and time.time() - backup.get("good", 0) > BACKUP_LATE_S:
        problems.append(f"Seit Tagen keine Sicherung: {backup['problem']}")
    if steps.get("heimspiel", {}).get("problem"):
        problems.append(f"Heimspiel: {steps['heimspiel']['problem']}")
    if steps.get("emulatoren", {}).get("problem"):
        problems.append(steps["emulatoren"]["problem"])
    if steps.get("vergleich", {}).get("problem"):
        problems.append(f"Anders als die anderen Geräte: {steps['vergleich']['problem']}")
    return {"on": read_json(CARE_SETTINGS, {}).get("on", True), "at": state.get("at"), "running": active,
            "backup": state.get("backup"), "backedUp": backup.get("good"), "log": state.get("log", [])[:8], "problems": problems,
            "version": read_json(os.path.join(decky.DECKY_PLUGIN_DIR, "package.json"), {}).get("version", "")}


def download(url: str) -> bytes:
    # Deckys Python findet die Zertifikate des Systems nicht von selbst.
    bundles = ("/etc/ssl/cert.pem", "/etc/pki/tls/cert.pem", "/etc/ssl/certs/ca-certificates.crt")
    ctx = ssl.create_default_context(cafile=next((b for b in bundles if os.path.exists(b)), None))
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=20, context=ctx) as r:
        return r.read(20_000_000)


def library_state() -> str:
    """Ändert sich, sobald Laufzeit etwas gespeichert hat oder aktualisiert wurde."""
    files = [CONFIG, os.path.realpath(LAUFZEIT), *glob.glob(f"{DATA}/*.json"), *glob.glob(f"{STORES}/*/*.json"), *glob.glob(f"{STORES}/*/*/*.json")]
    seen = []
    for path in sorted(files):
        try:
            info = os.stat(path)
            seen.append(f"{path}:{info.st_size}:{info.st_mtime_ns}")
        except OSError:
            pass
    return "|".join(seen)


library_lock = threading.Lock()
library_seen = {"state": "", "at": 0.0}


def library() -> list:
    """Jede Frage startet Laufzeit zweimal; gefragt wird deshalb nur, wenn sich etwas geändert hat."""
    with library_lock:
        state = library_state()
        if state == library_seen["state"] and time.monotonic() - library_seen["at"] < LIBRARY_MAX_AGE_S:
            return read_json(LIBRARY, [])
        found = read_library()
        if found:
            write_json(LIBRARY, found)
            library_seen.update(state=state, at=time.monotonic())
        return found


def on_network(path: str) -> bool:
    """Ob eine Datei auf einem Server liegt, auch wenn das Laufwerk gerade nicht eingebunden ist (autofs)."""
    with open("/proc/mounts", encoding="utf-8") as f:
        mounts = [line.split()[1:3] for line in f]
    # Dasselbe Laufwerk kann zweimal dastehen: erst autofs, darauf das echte.
    inside = [(len(at), kind) for at, kind in mounts if path.startswith(at.replace("\\040", " ").rstrip("/") + "/")]
    return max(inside, default=(0, ""), key=lambda m: m[0])[1] in ("nfs", "nfs4", "cifs", "smb3", "autofs")


def read_library() -> list:
    covers = {}
    for store in ("epic", "gog", "amazon"):
        for g in read_json(f"{STORES}/{store}/library.json", []):
            covers[f"{store}:{g['app_name']}"] = g.get("cover_url")
    with ThreadPoolExecutor(2) as both:
        listed, everything = both.submit(cli, "game", "list"), both.submit(cli, "library", "list")
        games, everything = {g["id"]: g for g in listed.result()}, everything.result()
    config = read_json(CONFIG, {})
    chosen = (config.get("library") or {}).get("steam_apps") or {}
    exes = {g["id"]: g.get("exe_path") or "" for g in config.get("games", [])}
    out = []
    for g in everything:
        if g.get("hidden"):
            continue
        game = games.get(g.get("game_id"), {})
        entry = {
            "key": g["key"],
            "name": g["name"],
            "source": g["source"],
            "gameId": g.get("game_id") if g["installed"] else None,
            "cover": covers.get(g["key"]),
            "wide": (game.get("artwork") or {}).get("wide"),
            "network": on_network(exes.get(g.get("game_id"), "")),
            "playtime": g.get("playtime_secs") or 0,
            "lastPlayed": g.get("last_played") or 0,
        }
        umu = re.fullmatch(r"umu-(\d+)", game.get("umu_id") or "")
        if g["key"] in chosen:
            entry["steamId"] = chosen[g["key"]]
        elif umu:
            entry["steamId"] = int(umu[1])
        out.append(entry)
    return out


def image(source: str) -> dict | None:
    """Ein Bild als Base64, wie Steam es für eigene Cover haben will."""
    if source.startswith("https://"):
        data = download(source)
    else:
        with open(source, "rb") as f:
            data = f.read()
    kind = "png" if data[:4] == b"\x89PNG" else "jpg" if data[:2] == b"\xff\xd8" else None
    return {"data": base64.b64encode(data).decode(), "type": kind} if kind else None


def artwork(key: str, game_id: str, cover: str | None, wide: str | None) -> dict:
    """Alle Bilder eines Spiels. Was Laufzeit noch nicht hat, holt es von SteamGridDB, sonst hilft der Store aus."""
    if not re.fullmatch(r"[0-9a-f-]{36}", game_id):
        return {}

    def local(suffix: str) -> str | None:
        return next(iter(glob.glob(f"{DATA}/artwork/{game_id}{suffix}.*")), None)

    missing = [k for k in ("cover", "hero", "logo") if not local("" if k == "cover" else f"_{k}")]
    if not wide and not local("_wide"):
        missing.append("wide")
    if missing:
        try:
            for picked in cli("game", "artwork", game_id, "--kinds", ",".join(missing), timeout=60):
                if picked["kind"] == "wide":
                    wide = picked["url"]
        except (RuntimeError, ValueError, KeyError, subprocess.TimeoutExpired) as e:
            decky.logger.warning(f"Bilder für {game_id}: {e}")
    hero = None
    if not local("_hero") and not key.startswith("local"):
        try:
            hero = store_info(key)["hero"]
        except NOT_FETCHED as e:
            decky.logger.warning(f"Store-Bild für {key}: {e}")

    out = {}
    for name, suffix, url in (("cover", "", cover), ("hero", "_hero", hero), ("logo", "_logo", None), ("wide", "_wide", wide)):
        source = local(suffix) or url
        try:
            found = image(source) if source else None
        except NOT_FETCHED as e:
            decky.logger.warning(f"Bild {name} für {game_id}: {e}")
            found = None
        if found:
            out[name] = found
    return out


IMAGE_TYPES = ((b"\x89PNG", "image/png"), (b"\xff\xd8", "image/jpeg"), (b"\0\0\1\0", "image/x-icon"), (b"RIFF", "image/webp"))


def icon_source(game_id: str, cover: str | None) -> dict | None:
    """Woraus das Symbol eines Spiels entsteht: das in Laufzeit gewählte, sonst das Cover. Auf jedem Gerät dasselbe."""
    if not re.fullmatch(r"[0-9a-f-]{36}", game_id):
        return None
    game = next((g for g in read_json(CONFIG, {}).get("games", []) if g.get("id") == game_id), {})
    for source in (game.get("steamgriddb_icon_url"), *glob.glob(f"{DATA}/artwork/{game_id}.*"), cover):
        if not source:
            continue
        try:
            if source.startswith("https://"):
                data = download(source)
            else:
                with open(source, "rb") as f:
                    data = f.read()
        except NOT_FETCHED as e:
            decky.logger.warning(f"Symbol für {game_id}: {e}")
            continue
        kind = next((kind for start, kind in IMAGE_TYPES if data.startswith(start)), None)
        if kind:
            return {"data": base64.b64encode(data).decode(), "type": kind}
    return None


def save_icon(name: str, png: str) -> str:
    """Steam merkt sich nur den Ort; die Datei muss liegen bleiben."""
    data = base64.b64decode(png, validate=True)
    if not re.fullmatch(r"[0-9a-z-]{1,36}", name) or not data.startswith(b"\x89PNG"):
        raise ValueError("Kein Symbol")
    path = os.path.join(RUNTIME, "symbole", f"{name}.png")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(data)
    return path


def plain(text: str | None) -> str:
    text = re.sub(r"<!--.*?-->|<[^>]+>", " ", text or "", flags=re.S)
    return re.sub(r"[\s\\]+", " ", html.unescape(text)).strip()


def store_info(key: str) -> dict:
    """Beschreibung und Bilder eines Store-Spiels."""
    store, _, app = key.partition(":")
    info = {"text": "", "tags": [], "hero": None, "shots": []}
    if store == "epic" and re.fullmatch(r"[\w.-]+", app):
        m = read_json(f"{STORES}/epic/legendary/metadata/{app}.json", {}).get("metadata", {})
        images = {i.get("type"): i.get("url") for i in m.get("keyImages", [])}
        info["text"] = plain(m.get("description"))
        info["tags"] = [m.get("developer")]
        info["hero"] = images.get("DieselGameBox") or images.get("DieselGameBoxTall")
    elif store == "gog" and app.isdigit():
        url = f"https://api.gog.com/products/{app}?expand=description,screenshots&locale=de-DE"
        d = json.loads(download(url))
        info["text"] = plain((d.get("description") or {}).get("full") or (d.get("description") or {}).get("lead"))
        info["tags"] = [(d.get("release_date") or "")[:4]]
        background = (d.get("images") or {}).get("background")
        info["hero"] = "https:" + background if background else None
        for s in (d.get("screenshots") or [])[:8]:
            t = s["formatter_template_url"]
            info["shots"].append({"small": t.replace("{formatter}", "ggvgm"), "full": t.replace("{formatter}", "ggvgl_2x")})
    elif store == "amazon":
        for e in read_json(f"{STORES}/amazon/nile-config/nile/library.json", []):
            p = e.get("product", {})
            if p.get("id") != app:
                continue
            d = p.get("productDetail", {}).get("details", {})
            info["text"] = plain(p.get("description") or d.get("shortDescription"))
            info["tags"] = [(d.get("releaseDate") or "")[:4], d.get("developer"), *(d.get("genres") or [])[:3]]
            info["hero"] = d.get("backgroundUrl1") or d.get("backgroundUrl2")
            info["shots"] = [{"small": s, "full": s} for s in (d.get("screenshots") or [])[:8]]
            break
    info["text"] = info["text"][:400]
    info["tags"] = [t for t in info["tags"] if t]
    info["free"] = shutil.disk_usage(HOME).free
    return info


def alive(pid: int) -> bool:
    try:
        with open(f"/proc/{pid}/cmdline", "rb") as f:
            return LOG.encode() in f.read()
    except OSError:
        return False


def start_install(key: str, name: str) -> dict:
    current = install_status()
    if current and current["state"] == "running":
        return current
    if not re.fullmatch(r"(epic|gog|amazon):[\w.-]+", key):
        raise ValueError(f"Kein Store-Spiel: {key}")
    os.makedirs(RUNTIME, exist_ok=True)
    # Sonst gälte kurz noch der Stand der vorigen Installation.
    if os.path.exists(LOG):
        os.remove(LOG)
    # `script` stellt ein Terminal bereit; nur dort meldet Laufzeit jedes Prozent. Läuft weiter, auch wenn
    # Decky neu startet.
    command = f"exec {shlex.quote(LAUFZEIT)} store install {shlex.quote(key)}"
    proc = subprocess.Popen(
        ["script", "-qefc", command, LOG], env=env(), start_new_session=True,
        stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    write_json(INSTALL, {"key": key, "name": name, "pid": proc.pid})
    asyncio.get_running_loop().run_in_executor(None, proc.wait)
    return {"key": key, "name": name, "state": "running", "percent": 0, "error": None}


def install_status() -> dict | None:
    job = read_json(INSTALL, None)
    if not job:
        return None
    try:
        with open(LOG, "rb") as f:
            f.seek(max(0, os.path.getsize(LOG) - 6000))
            text = ANSI.sub("", f.read().decode(errors="replace"))
    except OSError:
        text = ""
    percents = re.findall(r": (\d{1,3}) %", text)
    status = {"key": job["key"], "name": job["name"], "percent": int(percents[-1]) if percents else 0, "error": None}
    if alive(job["pid"]):
        return {**status, "state": "running"}
    if job.get("cancelled"):
        return {**status, "state": "cancelled"}
    if re.search(r"^Installed .+ \([0-9a-f]{8}\)", text, re.M):
        return {**status, "state": "done", "percent": 100}
    errors = re.findall(r"^error: (.+)$", text, re.M | re.I)
    return {**status, "state": "failed", "error": errors[-1].strip()[:300] if errors else "Unerwartet beendet"}


def cancel_install():
    job = read_json(INSTALL, None)
    if not job or not alive(job["pid"]):
        return
    write_json(INSTALL, {**job, "cancelled": True})
    children = subprocess.run(["pgrep", "-P", str(job["pid"])], capture_output=True, text=True).stdout.split()
    for pid in children:
        os.kill(int(pid), signal.SIGTERM)


class ConsoleService:
    """Spricht mit dist/dienst.py, das ES-DE liest und Bilder ausliefert."""

    def __init__(self):
        script = os.path.join(decky.DECKY_PLUGIN_DIR, "dist/dienst.py")
        self.log = open(os.path.join(decky.DECKY_PLUGIN_LOG_DIR, "konsolen.log"), "w", encoding="utf-8")
        self.proc = subprocess.Popen(
            ["/usr/bin/python3", script, HOME, RUNTIME, decky.DECKY_PLUGIN_SETTINGS_DIR],
            env=env(), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=self.log, text=True,
        )
        self.url = json.loads(self.proc.stdout.readline())

    def remote(self, tell):
        """Meldet jede Taste der Fernbedienung, bis der Dienst endet."""
        for line in self.proc.stdout:
            tell(*json.loads(line))

    def call(self, name: str, *args) -> dict:
        """{"result": …} oder {"error": …} mit einem Text zum Anzeigen."""
        request = urllib.request.Request(f"{self.url}/{name}", data=json.dumps(args).encode())
        try:
            with urllib.request.urlopen(request, timeout=60) as r:
                return json.load(r)
        except OSError as e:
            decky.logger.error(f"Konsolen, {name}: {e}")
            return {"error": "Der Server antwortet nicht. Ist er an?"}

    def close(self):
        self.proc.kill()
        self.log.close()


def consoles(service: ConsoleService, cached: bool) -> dict:
    if cached:
        return {"consoles": read_json(CONSOLES, [])}
    answer = service.call("consoles")
    if "error" in answer:
        return {"consoles": read_json(CONSOLES, []), "error": answer["error"]}
    write_json(CONSOLES, answer["result"])
    return {"consoles": answer["result"]}


def console_mine(service: ConsoleService, cached: bool) -> list:
    """Zuletzt gespielte Spiele und Favoriten; ist der Server aus, die zuletzt bekannten."""
    answer = {} if cached else service.call("mine")
    if "result" not in answer:
        return read_json(MINE, [])
    write_json(MINE, answer["result"])
    return answer["result"]


def console_games(service: ConsoleService, console: str) -> dict:
    answer = service.call("games", console)
    return {"games": answer.get("result", []), "error": answer.get("error")}


def launch(service: ConsoleService, *call) -> dict:
    """Legt den Startbefehl für starten.py bereit und gibt zurück, womit Steam es aufruft."""
    answer = service.call(*call)
    if "error" in answer:
        return answer
    write_json(START, answer["result"]["job"])
    art = {}
    for name, source in answer["result"]["art"].items():
        try:
            art[name] = image(source) if source else None
        except NOT_FETCHED as e:
            decky.logger.warning(f"Startbild {name}: {e}")
    script = os.path.join(decky.DECKY_PLUGIN_DIR, "dist/starten.py")
    return {"script": f'"{script}" "{RUNTIME}"', "art": {k: v for k, v in art.items() if v}}


class Plugin:
    async def _main(self):
        os.makedirs(RUNTIME, exist_ok=True)
        # Eigene Helfer: ein nicht erreichbarer Server soll Laufzeit nicht mit blockieren.
        self.pool = ThreadPoolExecutor(4)
        self.service = await self._console(ConsoleService)
        loop = asyncio.get_running_loop()
        tell = lambda *key: asyncio.run_coroutine_threadsafe(decky.emit("fernbedienung", *key), loop)
        threading.Thread(target=self.service.remote, args=(tell,), daemon=True).start()
        self.shop = ladenstil.Shop(lambda links: asyncio.run_coroutine_threadsafe(decky.emit("ladenstile", links), loop))
        try:
            await self._console(care_setup)
        except (OSError, RuntimeError, subprocess.SubprocessError) as e:
            decky.logger.warning("Pflege nicht eingerichtet: %s", e)
        try:
            await self._console(menu_setup)
        except (OSError, subprocess.SubprocessError) as e:
            decky.logger.warning("Startmenü nicht eingerichtet: %s", e)

    async def _unload(self):
        self.service.close()
        self.shop.close()
        self.pool.shutdown(wait=False, cancel_futures=True)

    async def _console(self, fn, *args):
        return await asyncio.get_running_loop().run_in_executor(self.pool, fn, *args)

    async def shop_open(self, css: str) -> bool:
        return await self._console(self.shop.open, css)

    async def shop_close(self):
        await self._console(self.shop.close)

    async def version(self) -> str:
        return read_json(os.path.join(decky.DECKY_PLUGIN_DIR, "package.json"), {}).get("version", "")

    async def care(self) -> dict:
        return await self._console(care_state)

    async def care_on(self, on: bool) -> dict:
        write_json(CARE_SETTINGS, {"on": on})
        await self._console(care_setup)
        return await self._console(care_state)

    async def care_now(self) -> dict:
        await self._console(systemctl, "start", "--no-block", f"{CARE_UNIT}.service")
        return await self._console(care_state)

    async def media_url(self) -> str:
        return self.service.url

    async def consoles(self, cached: bool) -> dict:
        return await self._console(consoles, self.service, cached)

    async def console_games(self, console: str) -> dict:
        return await self._console(console_games, self.service, console)

    async def console_mine(self, cached: bool) -> list:
        return await self._console(console_mine, self.service, cached)

    async def console_scenes(self, console: str) -> list:
        return (await self._console(self.service.call, "scenes", console)).get("result", [])

    async def console_search(self, text: str) -> dict:
        return await self._console(self.service.call, "search", text)

    async def console_same(self, name: str) -> dict:
        return await self._console(self.service.call, "same", name)

    async def console_details(self, system: str, path: str) -> dict:
        return await self._console(self.service.call, "details", system, path)

    async def console_favorite(self, system: str, path: str, on: bool):
        await self._console(self.service.call, "favorite", system, path, on)

    async def console_launch(self, system: str, path: str) -> dict:
        return await self._console(launch, self.service, "launch", system, path)

    async def films(self, cached: bool) -> dict:
        return await self._console(self.service.call, "films", cached)

    async def film(self, title: int) -> dict:
        return await self._console(self.service.call, "film", title)

    async def film_launch(self, title: int, file: int, name: str, start: float) -> dict:
        return await self._console(launch, self.service, "film_launch", title, file, name, start)

    async def film_trailer(self, title: int, name: str, url: str) -> dict:
        return await self._console(launch, self.service, "film_trailer", title, name, url)

    async def film_stands(self) -> dict:
        return await self._console(self.service.call, "film_stands")

    async def film_mark(self, file: int, watched: bool) -> dict:
        return await self._console(self.service.call, "film_mark", file, watched)

    async def film_setup(self, url: str | None, token: str | None) -> dict:
        return await self._console(self.service.call, "film_setup", url, token)

    async def tv_channels(self, cached: bool, force: bool = False) -> dict:
        return await self._console(self.service.call, "tv_channels", cached, force)

    async def tv_channel(self, channel_id: str) -> dict:
        return await self._console(self.service.call, "tv_channel", channel_id)

    async def tv_favorite(self, channel_id: str, on: bool) -> dict:
        return await self._console(self.service.call, "tv_favorite", channel_id, on)

    async def tv_move_favorite(self, channel_id: str, delta: int) -> dict:
        return await self._console(self.service.call, "tv_move_favorite", channel_id, delta)

    async def tv_guide(self, ids: list) -> dict:
        return await self._console(self.service.call, "tv_guide", ids)

    async def tv_launch(self, channel_id: str, queue_ids: list | None = None) -> dict:
        return await self._console(launch, self.service, "tv_launch", channel_id, queue_ids)

    async def tv_setup(self, packs: list | None, custom_url: str | None, custom_epg: str | None) -> dict:
        return await self._console(self.service.call, "tv_setup", packs, custom_url, custom_epg)

    async def radio_play(self, channel_id: str) -> dict:
        return await self._console(self.service.call, "radio_play", channel_id)

    async def radio_stop(self) -> dict:
        return await self._console(self.service.call, "radio_stop")

    async def radio_state(self) -> dict:
        return await self._console(self.service.call, "radio_state")

    async def radio_peek(self, channel_id: str) -> dict:
        return await self._console(self.service.call, "radio_peek", channel_id)

    async def rubrik_page(self, area: str, cached: bool) -> dict:
        return await self._console(self.service.call, "rubrik_page", area, cached)

    async def rubrik_series(self, ref: str) -> dict:
        return await self._console(self.service.call, "rubrik_series", ref)

    async def rubrik_about(self, ref: str) -> dict:
        return await self._console(self.service.call, "rubrik_about", ref)

    async def rubrik_search(self, text: str) -> dict:
        return await self._console(self.service.call, "rubrik_search", text)

    async def rubrik_mark(self, title: dict, on: bool) -> dict:
        return await self._console(self.service.call, "rubrik_mark", title, on)

    async def rubrik_launch(self, title: dict, again: bool = False) -> dict:
        return await self._console(launch, self.service, "rubrik_launch", title, again)

    async def mediathek_list(self, cached: bool, channel: str = "") -> dict:
        return await self._console(self.service.call, "mediathek_list", cached, channel)

    async def mediathek_show(self, channel: str, topic: str) -> dict:
        return await self._console(self.service.call, "mediathek_show", channel, topic)

    async def mediathek_favorite(self, item_id: str, on: bool) -> dict:
        return await self._console(self.service.call, "mediathek_favorite", item_id, on)

    async def mediathek_search(self, text: str) -> dict:
        return await self._console(self.service.call, "mediathek_search", text)

    async def mediathek_details(self, item_id: str) -> dict:
        return await self._console(self.service.call, "mediathek_details", item_id)

    async def mediathek_mark(self, item_id: str, seen: bool) -> dict:
        return await self._console(self.service.call, "mediathek_mark", item_id, seen)

    async def mediathek_launch(self, item_id: str, again: bool = False) -> dict:
        return await self._console(launch, self.service, "mediathek_launch", item_id, again)

    async def film_lookup(self, kind: str, imdb: str, cached: bool = False) -> dict:
        return await self._console(self.service.call, "film_lookup", kind, imdb, cached)

    async def stremio_setup(self, email: str | None, password: str | None, logout: bool = False, refresh: bool = False) -> dict:
        return await self._console(self.service.call, "stremio_setup", email, password, logout, refresh)

    async def stremio_home(self, cached: bool) -> dict:
        return await self._console(self.service.call, "stremio_home", cached)

    async def stremio_sync(self) -> dict:
        return await self._console(self.service.call, "stremio_sync")

    async def stremio_discover(self, cached: bool) -> dict:
        return await self._console(self.service.call, "stremio_discover", cached)

    async def stremio_search(self, text: str) -> dict:
        return await self._console(self.service.call, "stremio_search", text)

    async def stremio_details(self, kind: str, item_id: str) -> dict:
        return await self._console(self.service.call, "stremio_details", kind, item_id)

    async def stremio_streams(self, kind: str, video_id: str) -> dict:
        return await self._console(self.service.call, "stremio_streams", kind, video_id)

    async def stremio_library(self, kind: str, item_id: str, add: bool) -> dict:
        return await self._console(self.service.call, "stremio_library", kind, item_id, add)

    async def stremio_mark(self, kind: str, item_id: str, video_id: str, seen: bool) -> dict:
        return await self._console(self.service.call, "stremio_mark", kind, item_id, video_id, seen)

    async def stremio_launch(self, kind: str, item_id: str, video_id: str, stream: str | None, name: str, again: bool = False) -> dict:
        return await self._console(launch, self.service, "stremio_launch", kind, item_id, video_id, stream, name, again)

    async def stremio_trailer(self, item_id: str, name: str, url: str) -> dict:
        return await self._console(launch, self.service, "stremio_trailer", item_id, name, url)


    async def _call(self, fn, *args):
        return await asyncio.get_running_loop().run_in_executor(None, fn, *args)

    async def apps(self) -> list:
        """Streaming-Seiten für die Leiste; sie brauchen Brave."""
        # Für den Benutzer oder für das ganze System installiert
        if not any(os.path.isdir(os.path.join(place, "app/com.brave.Browser")) for place in (os.path.join(HOME, ".local/share/flatpak"), "/var/lib/flatpak")):
            return []
        script = os.path.join(decky.DECKY_PLUGIN_DIR, "dist/netz.py")
        return [{"name": name, "exe": "/usr/bin/python3", "options": f'"{script}" {site}'}
                for name, site in (("YouTube", "youtube"), ("Netflix", "netflix"), ("Prime Video", "prime"))]

    async def available(self) -> bool:
        return os.path.exists(LAUFZEIT)

    async def launcher(self) -> str:
        return LAUFZEIT

    async def library_cached(self) -> list:
        return read_json(LIBRARY, [])

    async def library(self) -> list:
        return await self._call(library)

    async def artwork(self, key: str, game_id: str, cover: str | None, wide: str | None) -> dict:
        return await self._call(artwork, key, game_id, cover, wide)

    async def icon_source(self, game_id: str, cover: str | None) -> dict | None:
        return await self._call(icon_source, game_id, cover)

    async def save_icon(self, name: str, png: str) -> str:
        return await self._call(save_icon, name, png)

    async def store_info(self, key: str) -> dict:
        return await self._call(store_info, key)

    async def start_install(self, key: str, name: str) -> dict:
        return start_install(key, name)

    async def install_status(self) -> dict | None:
        return install_status()

    async def clear_install(self):
        job = read_json(INSTALL, None)
        if job and not alive(job["pid"]):
            os.remove(INSTALL)

    async def cancel_install(self):
        cancel_install()

    async def get_created(self) -> list:
        """Spiele, deren Steam-Eintrag Heimspiel angelegt hat. Nur diese darf es wieder entfernen."""
        return read_json(CREATED, [])

    async def set_created(self, ids: list):
        write_json(CREATED, ids)
