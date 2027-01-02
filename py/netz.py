"""Öffnet eine Streaming-Seite in Brave: Vollbild, eigenes Profil, bedient von der Erweiterung in browser/."""
import glob
import hashlib
import json
import os
import shutil
import signal
import subprocess
import sys
import time

import beenden
import fernbedienung

APP = "com.brave.Browser"
SITES = {
    "netflix": "https://www.netflix.com/browse",
    "prime": "https://www.amazon.de/gp/video/storefront",
    "youtube": "https://www.youtube.com/",
}


def leftovers(profile: str) -> list[int]:
    """Browser, die noch mit unserem Profil laufen."""
    found = []
    for pid in filter(str.isdigit, os.listdir("/proc")):
        try:
            with open(f"/proc/{pid}/cmdline", "rb") as file:
                if f"--user-data-dir={profile}".encode() in file.read().split(b"\0"):
                    found.append(int(pid))
        except OSError:
            pass
    return found


def clear(profile: str) -> None:
    """Ein hängengebliebener Browser nähme die neue Seite an sich, und Steam hielte sie für schon beendet."""
    for sign, tries in ((signal.SIGTERM, 30), (signal.SIGKILL, 10)):
        for _ in range(tries):
            pids = leftovers(profile)
            if not pids:
                return
            for pid in pids:
                try:
                    os.kill(pid, sign)
                except OSError:
                    pass
            time.sleep(0.1)


def adjust(path: str, wanted: dict) -> None:
    """Ändert einzelne Einstellungen in einer Datei des Browsers und lässt den Rest stehen."""
    def merge(into: dict, values: dict) -> None:
        for key, value in values.items():
            if isinstance(value, dict):
                merge(into.setdefault(key, {}), value)
            else:
                into[key] = value

    try:
        with open(path) as file:
            settings = json.load(file)
    except (OSError, ValueError):
        settings = {}
    merge(settings, wanted)
    os.makedirs(os.path.dirname(path), mode=0o700, exist_ok=True)
    with open(path + ".neu", "w") as file:
        json.dump(settings, file)
    os.replace(path + ".neu", path)


def unpack(config: str) -> str:
    """Legt die Erweiterung in einen Ordner mit eigenem Namen je Fassung.

    Der Browser merkt sich den Hintergrunddienst zu einem Ordner und behielte nach einem Update den alten.
    """
    source = os.path.join(os.path.dirname(os.path.abspath(__file__)), "browser")
    digest = hashlib.sha256()
    for path in sorted(glob.glob(f"{source}/*")):
        with open(path, "rb") as file:
            digest.update(os.path.basename(path).encode() + b"\0" + file.read())
    target = os.path.join(config, f"erweiterung-{digest.hexdigest()[:12]}")
    for old in glob.glob(f"{config}/erweiterung-*"):
        if old != target:
            shutil.rmtree(old, ignore_errors=True)
    shutil.copytree(source, target, dirs_exist_ok=True)
    return target


def command(site: str, extra: list[str]) -> list[str]:
    # Ein eigener Konfigurationsordner statt nur eines Profils: Nur dort darf der abgeschottete Teil das Widevine-Modul lesen.
    config = os.path.expanduser(f"~/.var/app/{APP}/config/heimspiel-netz")
    profile = os.path.join(config, "BraveSoftware/Brave-Browser")
    os.makedirs(profile, mode=0o700, exist_ok=True)
    clear(profile)
    extension = unpack(config)
    # Ohne Zustimmung holt Brave Widevine nicht. Beim allerersten Mal dauert das ein paar Minuten, ab dem nächsten Start
    # geht die Wiedergabe. Dunkel, sonst blitzt das leere Fenster weiß auf. Hinweise des Browsers selbst nähmen der Seite die Tasten weg: also aus.
    adjust(os.path.join(profile, "Local State"), {"brave": {"widevine_opted_in": True, "p3a": {"enabled": False, "notice_acknowledged": True}}})
    adjust(os.path.join(profile, "Default/Preferences"), {"translate": {"enabled": False}, "browser": {"theme": {"color_scheme": 2, "color_scheme2": 2}}})
    return [
        "flatpak", "run", f"--env=HEIMSPIEL_CONFIG={config}",
        "--command=sh", APP, "-c", 'XDG_CONFIG_HOME="$HEIMSPIEL_CONFIG" exec brave "$@"', "brave",
        f"--user-data-dir={profile}", "--ozone-platform=x11", "--kiosk", "--force-device-scale-factor=2", "--lang=de", "--accept-lang=de-DE,de",
        "--force-dark-mode", "--no-first-run", "--password-store=basic", "--autoplay-policy=no-user-gesture-required",
        f"--load-extension={extension}", "--disable-features=DisableLoadExtensionCommandLineSwitch",
        *extra, f"--app=file://{extension}/start.html?{SITES[site]}",
    ]


def main() -> int:
    browser = subprocess.Popen(command(sys.argv[1], sys.argv[2:]))
    signal.signal(signal.SIGTERM, lambda *_: beenden.send(beenden.inside(browser.pid), signal.SIGTERM))
    try:
        fernbedienung.run(lambda: browser.poll() is None)
    except OSError as error:
        print("Controller:", error, file=sys.stderr)
    return browser.wait()


if __name__ == "__main__":
    sys.exit(main())
