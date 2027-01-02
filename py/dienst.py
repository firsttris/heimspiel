"""Eigener Prozess für Konsolenspiele und Filme, weil Deckys Python kein XML lesen kann.

Meldet auf der ersten Zeile seine Adresse und endet, sobald Heimspiel endet.
"""
import json
import os
import sys
import threading

import abgleich
import cec
from filme import Filme
from konsolen import Fehler, Konsolen
from mediathek import Mediathek
from medien import Medien
from radio import Radio
from rubriken import Rubriken
from stremio import Stremio
from trailer import Trailer
from tv import Tv

home, runtime, settings = sys.argv[1:4]
source = Konsolen(home, runtime, settings)
films = Filme(home, runtime, settings)
tv = Tv(home, runtime, settings)
radio = Radio(tv.station)
mediathek = Mediathek(home, runtime, settings)
rubriken = Rubriken(home, runtime, settings, mediathek)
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


def discover(cached: bool) -> dict:
    found = stremio.discover(cached)
    films.owned(found["titles"])
    return found


CALLS = {
    "consoles": source.consoles, "games": games, "mine": source.mine, "scenes": source.scenes, "same": source.same,
    "search": source.search, "details": source.details, "favorite": source.set_favorite, "launch": launch,
    "films": films.titles, "film": films.details, "film_launch": films.launch, "film_setup": films.setup,
    "film_stands": films.stands, "film_mark": films.mark, "film_trailer": films.trailer,
    "tv_channels": tv.channels, "tv_channel": tv.channel_details, "tv_favorite": tv.set_favorite,
    "tv_move_favorite": tv.move_favorite, "tv_guide": tv.guide,
    "tv_launch": tv.launch, "tv_setup": tv.setup,
    "radio_play": radio.play, "radio_stop": radio.stop, "radio_state": radio.state, "radio_peek": radio.peek,
    "mediathek_list": mediathek.browse, "mediathek_search": mediathek.search,
    "mediathek_details": mediathek.details, "mediathek_launch": mediathek.launch, "mediathek_mark": mediathek.mark,
    "mediathek_show": mediathek.show, "mediathek_favorite": mediathek.favorite,
    "rubrik_page": lambda area, cached: rubriken.start(cached) if area == "start" else rubriken.page(area, cached),
    "rubrik_series": rubriken.series, "rubrik_about": rubriken.about, "rubrik_search": rubriken.search, "rubrik_mark": rubriken.mark, "rubrik_launch": rubriken.launch,
    "film_lookup": films.lookup,
    "stremio_setup": stremio.setup, "stremio_home": stremio.home, "stremio_sync": stremio.sync, "stremio_discover": discover,
    "stremio_search": lambda text: films.owned(stremio.search(text)),
    "stremio_details": stremio.details, "stremio_streams": stremio.streams, "stremio_library": stremio.set_library, "stremio_mark": stremio.mark,
    "stremio_launch": stremio.launch, "stremio_trailer": stremio.trailer,
}


def call(name: str, args: list) -> dict:
    try:
        return {"result": CALLS[name](*args)}
    except Fehler as e:
        return {"error": str(e)}


media = Medien(source, os.path.join(runtime, "videos"), call, films.music, mediathek.picture, Trailer(os.path.join(runtime, "trailer")).get)
print(json.dumps(media.url), flush=True)
abgleich.start(runtime, settings, mediathek)
# Nach der Adresse folgt je Zeile eine Taste der Fernbedienung.
threading.Thread(target=cec.run, args=(lambda *key: print(json.dumps(key), flush=True),), daemon=True).start()
sys.stdin.read()
