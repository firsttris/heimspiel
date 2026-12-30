"""Streaming-Dienste (YouTube via VacuumTube, sonst Kiosk-Browser) für Heimspiel."""
import glob
import json
import os
import shutil
import subprocess
import time

from konsolen import Fehler

SERVICES = [
    {
        "id": "youtube",
        "name": "YouTube",
        "url": "https://www.youtube.com/tv",
        "color": "#c41212",
        "flatpak": "rocks.shy.VacuumTube",
        "flatpakArgs": ["--fullscreen"],
        "appimage": "DeckTube*.AppImage",
        "note": "TV-Oberfläche (4K)",
        "default": True,
    },
    {
        "id": "twitch",
        "name": "Twitch",
        "url": "https://www.twitch.tv",
        "color": "#6441a5",
        "note": "Livestreams (1080p)",
        "default": True,
    },
    {
        "id": "joyn",
        "name": "Joyn",
        "url": "https://www.joyn.de",
        "color": "#15803d",
        "note": "Free-TV & Mediathek",
        "default": True,
    },
    {
        "id": "crunchyroll",
        "name": "Crunchyroll",
        "url": "https://www.crunchyroll.com",
        "color": "#e65100",
        "note": "Anime (1080p)",
        "default": True,
    },
    {
        "id": "netflix",
        "name": "Netflix",
        "url": "https://www.netflix.com",
        "color": "#b91c1c",
        "note": "Kiosk-Browser (Widevine L3)",
        "default": False,
    },
    {
        "id": "prime",
        "name": "Prime Video",
        "url": "https://www.amazon.de/gp/video/storefront",
        "color": "#0284c7",
        "note": "Kiosk-Browser (Widevine L3)",
        "default": False,
    },
    {
        "id": "disney",
        "name": "Disney+",
        "url": "https://www.disneyplus.com",
        "color": "#1d4ed8",
        "note": "Kiosk-Browser (Widevine L3)",
        "default": False,
    },
    {
        "id": "rtlplus",
        "name": "RTL+",
        "url": "https://plus.rtl.de",
        "color": "#9333ea",
        "note": "Kiosk-Browser (Widevine L3)",
        "default": False,
    },
    {
        "id": "spotify",
        "name": "Spotify",
        "url": "https://open.spotify.com",
        "color": "#166534",
        "flatpak": "com.spotify.Client",
        "flatpakArgs": [],
        "note": "Musik & Podcasts",
        "default": False,
    },
]

FLATPAK_BROWSERS = [
    ("com.google.Chrome", "Chrome", "chromium"),
    ("com.microsoft.Edge", "Edge", "chromium"),
    ("org.chromium.Chromium", "Chromium", "chromium"),
    ("com.brave.Browser", "Brave", "chromium"),
    ("org.mozilla.firefox", "Firefox", "firefox"),
]

SYSTEM_BROWSERS = [
    ("google-chrome", "Chrome", "chromium"),
    ("google-chrome-stable", "Chrome", "chromium"),
    ("microsoft-edge", "Edge", "chromium"),
    ("chromium", "Chromium", "chromium"),
    ("brave-browser", "Brave", "chromium"),
    ("firefox", "Firefox", "firefox"),
]


def _read(path: str, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _write(path: str, value):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + ".neu", "w", encoding="utf-8") as f:
        json.dump(value, f, ensure_ascii=False)
    os.replace(path + ".neu", path)


def _installed_flatpaks() -> set[str]:
    if not shutil.which("flatpak"):
        return set()
    try:
        out = subprocess.run(
            ["flatpak", "list", "--app", "--columns=application"],
            capture_output=True, text=True, timeout=5,
        ).stdout
        return {line.strip() for line in out.splitlines() if line.strip()}
    except (OSError, subprocess.TimeoutExpired):
        return set()


def _find_appimage(home: str, pattern: str) -> str | None:
    for folder in (os.path.join(home, "Applications"), os.path.join(home, ".local/bin")):
        matches = sorted(glob.glob(os.path.join(folder, pattern)))
        for path in matches:
            if os.access(path, os.X_OK):
                return path
    return None


def _detect_browser(flatpaks: set[str]) -> dict | None:
    for app_id, label, kind in FLATPAK_BROWSERS:
        if app_id in flatpaks:
            return {"mode": "flatpak", "cmd": ["flatpak", "run", app_id], "label": label, "kind": kind}
    for binary, label, kind in SYSTEM_BROWSERS:
        found = shutil.which(binary)
        if found:
            return {"mode": "system", "cmd": [found], "label": label, "kind": kind}
    return None


def _kiosk_argv(browser: dict, url: str) -> list[str]:
    if browser["kind"] == "firefox":
        return [*browser["cmd"], "--kiosk", url]
    return [
        *browser["cmd"],
        "--kiosk",
        "--start-fullscreen",
        "--no-first-run",
        "--no-default-browser-check",
        url,
    ]


class Streaming:
    def __init__(self, home: str, runtime: str, settings: str):
        self.home = home
        self.config_path = os.path.join(settings, "streaming.json")
        self.played_path = os.path.join(runtime, "streaming-gesehen.json")

    def _enabled(self) -> list[str]:
        saved = _read(self.config_path, {})
        defaults = [s["id"] for s in SERVICES if s["default"]]
        ids = saved.get("services") if isinstance(saved.get("services"), list) else defaults
        valid = {s["id"] for s in SERVICES}
        return [i for i in ids if i in valid]

    def setup(self, services: list[str] | None = None) -> dict:
        if services is not None:
            valid = {s["id"] for s in SERVICES}
            _write(self.config_path, {"services": [i for i in services if i in valid]})
        enabled = self._enabled()
        return {
            "services": enabled,
            "available": [{"id": s["id"], "name": s["name"], "note": s["note"]} for s in SERVICES],
        }

    def _resolve(self, svc: dict, flatpaks: set[str], browser: dict | None) -> tuple[list[str] | None, str, bool]:
        """Liefert (Startbefehl, Anzeige-Badge, ob native App genutzt wird)."""
        fp = svc.get("flatpak")
        if fp and fp in flatpaks:
            label = "VacuumTube" if fp == "rocks.shy.VacuumTube" else "App"
            return ["flatpak", "run", fp, *svc.get("flatpakArgs", [])], label, True
        if svc.get("appimage"):
            found = _find_appimage(self.home, svc["appimage"])
            if found:
                return [found], "DeckTube", True
        if browser:
            return _kiosk_argv(browser, svc["url"]), browser["label"], False
        return None, "Kein Browser", False

    def list(self) -> dict:
        enabled = set(self._enabled())
        flatpaks = _installed_flatpaks()
        browser = _detect_browser(flatpaks)
        played = _read(self.played_path, {})
        out = []
        for s in SERVICES:
            if s["id"] not in enabled:
                continue
            argv, runner, native = self._resolve(s, flatpaks, browser)
            out.append({
                "id": s["id"],
                "name": s["name"],
                "color": s["color"],
                "note": s["note"],
                "runner": runner,
                "native": native,
                "ready": bool(argv),
                "last": played.get(s["id"], 0),
            })
        return {"services": out, "browser": browser["label"] if browser else None}

    def launch(self, service_id: str) -> dict:
        svc = next((s for s in SERVICES if s["id"] == service_id), None)
        if not svc:
            raise Fehler("Diesen Streaming-Dienst gibt es nicht.")
        flatpaks = _installed_flatpaks()
        browser = _detect_browser(flatpaks)
        argv, _, _ = self._resolve(svc, flatpaks, browser)
        if not argv:
            hint = "VacuumTube, Chrome oder Firefox" if svc["id"] == "youtube" else "Chrome, Edge oder Firefox"
            raise Fehler(f"Kein passender Starter gefunden. Installiere {hint} über Discover.")
        played = _read(self.played_path, {})
        played[svc["id"]] = int(time.time())
        _write(self.played_path, played)
        return {
            "job": {"argv": argv, "env": {}, "cwd": self.home, "key": f"streaming:{svc['id']}", "played": self.played_path},
            "art": {},
        }
