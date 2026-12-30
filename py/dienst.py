"""Eigener Prozess für Konsolenspiele und Filme, weil Deckys Python kein XML lesen kann.

Meldet auf der ersten Zeile seine Adresse und endet, sobald Heimspiel endet.
"""
import json
import os
import sys

from filme import Filme
from konsolen import Fehler, Konsolen
from medien import Medien
from stremio import Stremio

home, runtime, settings = sys.argv[1:4]
source = Konsolen(home, runtime, settings)
films = Filme(home, runtime, settings)
stremio = Stremio(home, runtime, settings)


def games(console: str) -> list:
    found = source.games(console)
    by_system = {g["system"] for g in found}
    # Sammlungen mischen Konsolen; deren Cover entstehen beim Ansehen.
    if len(by_system) == 1:
        media.prepare(by_system.pop(), [os.path.splitext(g["path"])[0] for g in found])
    return found


def launch(system: str, path: str) -> dict:
    media.stop_preparing()
    job = source.launch(system, path)
    stem = os.path.splitext(path)[0]
    art = {name: source.media(system, kind, stem) for name, kind in (("cover", "covers"), ("hero", "fanart"), ("logo", "marquees"))}
    return {"job": job, "art": art}


CALLS = {
    "consoles": source.consoles, "games": games, "mine": source.mine, "scenes": source.scenes, "same": source.same, "search": source.search, "details": source.details, "favorite": source.set_favorite, "launch": launch,
    "films": films.titles, "film": films.details, "film_launch": films.launch, "film_setup": films.setup,
    "stremio_setup": stremio.setup, "stremio_home": stremio.home, "stremio_search": stremio.search, "stremio_details": stremio.details, "stremio_streams": stremio.streams, "stremio_library": stremio.set_library, "stremio_launch": stremio.launch,
}


def call(name: str, args: list) -> dict:
    try:
        return {"result": CALLS[name](*args)}
    except Fehler as e:
        return {"error": str(e)}


media = Medien(source, os.path.join(runtime, "videos"), call)
print(json.dumps(media.url), flush=True)
sys.stdin.read()
