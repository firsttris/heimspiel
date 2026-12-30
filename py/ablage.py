"""Kleine JSON-Dateien lesen und am Stück ersetzen."""
import json
import os
import threading


def read(path: str, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def write(path: str, value, mode: int = 0o644):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    # Je Thread eine eigene Zwischendatei: Der Server beantwortet mehrere Aufrufe zugleich.
    work = f"{path}.neu-{threading.get_ident()}"
    with open(os.open(work, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, mode), "w", encoding="utf-8") as f:
        os.fchmod(f.fileno(), mode)
        json.dump(value, f, ensure_ascii=False)
    os.replace(work, path)
