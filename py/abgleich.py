"""Hält Favoriten, Merkliste, TV-Auswahl und zuletzt Gespieltes auf mehreren Geräten gleich.

Treffpunkt ist ein Ordner, den alle sehen, etwa auf einem NAS. Er steht in `abgleich.json` bei den Einstellungen:
{"folder": "/pfad/zum/ordner"}; ohne die Datei passiert nichts. Jedes Gerät schreibt dort nur seine eigene Datei und
liest die der anderen. Bei jedem Eintrag gilt die letzte Änderung, auch wenn er entfernt wurde. Ist der Ordner nicht
da, sammelt das Gerät weiter und gleicht später ab.
"""
import contextlib
import glob
import hashlib
import json
import os
import socket
import sys
import threading
import time

from ablage import read, write

EVERY_S = 30
# Geht die Uhr eines Geräts vor, soll es nicht für immer recht behalten.
AHEAD_S = 600
ORDER = "#reihenfolge"


class Zuordnung:
    """{Schlüssel: Wert}, etwa die Favoriten der Konsolen."""

    def __init__(self, path: str, stamp=None):
        self.path, self.stamp = path, stamp

    def load(self) -> dict | None:
        """None, wenn es nichts zu lesen gibt: Eine fehlende Datei heißt nicht, dass alles gelöscht wurde."""
        found = read(self.path, None)
        return found if isinstance(found, dict) else None

    def changed_at(self, _key: str, value) -> float | None:
        return self.stamp(value) if self.stamp else None

    def same(self, a, b) -> bool:
        return a == b

    def save(self, entries: dict):
        write(self.path, entries, 0o600)


class Liste(Zuordnung):
    """Eine Liste, in der jeder Eintrag einen Namen hat. Die Reihenfolge reist als eigener Eintrag mit."""

    def __init__(self, path: str, name):
        super().__init__(path)
        self.name = name

    def load(self) -> dict | None:
        found = read(self.path, None)
        if not isinstance(found, list):
            return None
        entries = {self.name(x): x for x in found}
        return {**entries, ORDER: list(entries)} if entries else {}

    def save(self, entries: dict):
        order = {key: i for i, key in enumerate(entries.get(ORDER) or [])}
        keys = [k for k in entries if k != ORDER]
        write(self.path, [entries[k] for k in sorted(keys, key=lambda k: order.get(k, len(order)))], 0o600)


class Auswahl(Zuordnung):
    """Einstellungen, die nur zusammen Sinn ergeben. Danach müssen die Zwischenspeicher weg."""

    def __init__(self, path: str, caches: list[str]):
        super().__init__(path)
        self.caches = caches

    def load(self) -> dict | None:
        found = super().load()
        return None if found is None else {"alles": found}

    def save(self, entries: dict):
        write(self.path, entries.get("alles") or {}, 0o600)
        for path in self.caches:
            if os.path.exists(path):
                os.remove(path)


class Stand(Zuordnung):
    """Wie weit eine Sendung der Mediathek gesehen ist: je Sendung eine Datei, die der Player schreibt."""

    def __init__(self, mediathek):
        super().__init__(mediathek.results)
        self.mediathek = mediathek
        self.times: dict[str, float] = {}

    def load(self) -> dict | None:
        if not os.path.isdir(self.path):
            return None
        known, out, self.times = None, {}, {}
        for path in glob.glob(f"{glob.escape(self.path)}/*.json"):
            key = os.path.basename(path)[:-5]
            stand = read(path, {})
            if not stand.get("duration"):
                continue
            if known is None:
                known = read(self.mediathek.known_path, {})
            self.times[key] = os.path.getmtime(path)
            # Das andere Gerät kennt die Sendung vielleicht noch nicht.
            out[key] = {"position": stand["position"], "duration": stand["duration"], "item": known.get(key)}
        return out

    def changed_at(self, key: str, _value) -> float | None:
        return self.times.get(key)

    def same(self, a, b) -> bool:
        """Was die Mediathek über die Sendung schreibt, ändert sich ständig und zählt nicht."""
        return bool(a and b) and (a["position"], a["duration"]) == (b["position"], b["duration"])

    def save(self, entries: dict, times: dict | None = None):
        have = self.load() or {}
        new = {k: v for k, v in entries.items() if not self.same(have.get(k), v)}
        items = [v["item"] for v in new.values() if v.get("item")]
        if items:
            self.mediathek._remember(items)
        for key, value in new.items():
            path = os.path.join(self.path, f"{key}.json")
            write(path, {"position": value["position"], "duration": value["duration"]})
            if times and key in times:
                os.utime(path, (times[key], times[key]))
        for key in have.keys() - entries.keys():
            os.remove(os.path.join(self.path, f"{key}.json"))


def last(value) -> float | None:
    return value.get("last") if isinstance(value, dict) else value if isinstance(value, (int, float)) else None


def device() -> str:
    """Name dieses Geräts; der Zusatz trennt zwei, die gleich heißen."""
    try:
        with open("/etc/machine-id", encoding="utf-8") as f:
            own = f.read().strip()
    except OSError:
        own = ""
    return f"{socket.gethostname().split('.')[0] or 'geraet'}-{hashlib.sha256(own.encode()).hexdigest()[:6]}"


class Abgleich:
    def __init__(self, runtime: str, settings: str, mediathek, name: str | None = None):
        at = lambda file: os.path.join(settings, file)
        self.config, self.journal_path, self.name = at("abgleich.json"), os.path.join(runtime, "abgleich.json"), name or device()
        self.journal: dict = read(self.journal_path, {})
        self.found: dict = {}
        self.sources: dict[str, Zuordnung] = {
            "konsolen-favoriten": Zuordnung(at("konsolen-favoriten.json")),
            "konsolen-gespielt": Zuordnung(at("konsolen-gespielt.json"), last),
            "tv-auswahl": Auswahl(at("tv.json"), [os.path.join(runtime, "tv.json"), os.path.join(runtime, "tv-epg.json")]),
            "tv-favoriten": Liste(at("tv-favoriten.json"), str),
            "tv-gesehen": Zuordnung(os.path.join(runtime, "tv-gesehen.json"), last),
            "mediathek-reihen": Liste(at("mediathek-favoriten.json"), lambda x: f"{x['item']['channel']}/{x['item']['topic'] or x['item']['title']}"),
            "mediathek-merkliste": Liste(at("mediathek-merkliste.json"), lambda x: x["ref"]),
            "mediathek-stand": Stand(mediathek),
        }

    def note(self, name: str) -> bool:
        """Hält fest, was sich auf diesem Gerät seit dem letzten Mal geändert hat."""
        source, first = self.sources[name], name not in self.journal
        found = self.found[name] = source.load()
        if found is None:
            return False
        noted = self.journal.setdefault(name, {})
        # Es zählt, wann die Datei zuletzt geändert wurde, nicht wann das hier auffällt: Dazwischen kann das Gerät tagelang aus gewesen sein.
        now = min(time.time(), os.path.getmtime(source.path))
        changed = False

        def after(key: str, at: float) -> float:
            """Was hier geändert wurde, kam nach dem, was hier schon bekannt war, auch wenn die Uhr eines anderen Geräts etwas vorgeht."""
            known = noted[key][1] if key in noted else 0
            return known + 0.001 if at <= known <= time.time() + AHEAD_S else at

        for key, value in found.items():
            if key not in noted or not source.same(noted[key][0], value):
                noted[key], changed = [value, after(key, source.changed_at(key, value) or now)], True
        for key, (value, _) in noted.items():
            if value is not None and key not in found:
                noted[key], changed = [None, after(key, now)], True
        return changed or first

    def take(self, name: str, others: list[dict]) -> bool:
        """Übernimmt, was ein anderes Gerät später geändert hat."""
        noted, fresh = self.journal.setdefault(name, {}), {}
        for other in others:
            for key, entry in (other.get(name) or {}).items():
                value, at = entry
                old = fresh.get(key) or noted.get(key)
                # Bei gleicher Zeit müssen sich alle Geräte für dasselbe entscheiden.
                if at <= time.time() + AHEAD_S and (old is None or (at, json.dumps(value, sort_keys=True)) > (old[1], json.dumps(old[0], sort_keys=True))):
                    fresh[key] = [value, at]
        if not fresh:
            return False
        noted.update(fresh)
        return True

    def put(self, name: str):
        source, noted = self.sources[name], self.journal[name]
        entries = {k: v for k, (v, _) in noted.items() if v is not None}
        if isinstance(source, Stand):
            source.save(entries, {k: at for k, (_, at) in noted.items()})
        else:
            source.save(entries)
        # Was eben geschrieben wurde, ist keine neue Änderung: Die Reihenfolge etwa ergibt sich erst beim Schreiben.
        for key, value in (source.load() or {}).items():
            noted[key] = [value, noted[key][1] if key in noted else time.time()]

    @contextlib.contextmanager
    def alone(self, name: str):
        """Was mit einer Liste schiefgeht, hält die anderen nicht auf.

        Ließ sie sich nicht speichern, etwa weil die Platte voll ist, gilt sie weiter als nicht übernommen. Sonst sähe es
        beim nächsten Mal so aus, als hätte hier jemand alles Neue wieder entfernt, und es verschwände auf allen Geräten.
        """
        before = dict(self.journal[name]) if name in self.journal else None
        try:
            yield
        except Exception as e:
            self.journal.pop(name, None)
            if before is not None:
                self.journal[name] = before
            print(f"Abgleich, {name}: {type(e).__name__}: {e}", file=sys.stderr, flush=True)

    def run_once(self):
        folder = read(self.config, {}).get("folder")
        if not folder:
            return
        changed, usable = False, []
        for name in self.sources:
            with self.alone(name):
                changed |= self.note(name)
                usable.append(name)
        # Ist das NAS nicht eingebunden, fehlt der Ordner; dann keinen daneben anlegen.
        reachable = os.path.isdir(folder)
        mine = os.path.join(folder, f"{self.name}.json")
        if reachable:
            others = [x for p in glob.glob(f"{glob.escape(folder)}/*.json") if p != mine and isinstance(x := read(p, None), dict)]
            for name in usable:
                with self.alone(name):
                    # Gerade eben hat Heimspiel selbst etwas geändert: Das kommt erst beim nächsten Mal dran.
                    if self.sources[name].load() != self.found[name]:
                        continue
                    lost = self.found[name] is None and bool(self.journal.get(name))
                    if self.take(name, others) or lost:
                        self.put(name)
                        changed = True
        if changed:
            write(self.journal_path, self.journal, 0o600)
        if reachable and (changed or read(mine, None) != self.journal):
            write(mine, self.journal, 0o600)

    def run(self):
        while True:
            try:
                self.run_once()
            except Exception as e:  # ein kaputter Eintrag darf den Abgleich nicht für immer beenden
                print(f"Abgleich: {type(e).__name__}: {e}", file=sys.stderr, flush=True)
            time.sleep(EVERY_S)


def start(runtime: str, settings: str, mediathek):
    threading.Thread(target=Abgleich(runtime, settings, mediathek).run, daemon=True).start()
