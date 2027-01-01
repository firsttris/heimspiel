"""Streams mit eingefügter Werbung: An jeder Werbung beginnt die Zeitzählung neu, und mpv findet keine Stelle dahinter.

Darum entsteht die Abspielliste hier, und zwar ab der gewünschten Stelle. mpv spielt sie immer von vorn.
"""
import os
import re
import ssl
import urllib.parse
import urllib.request

TIMEOUT_S = 15
OPTIONS = [
    "--demuxer-lavf-linearize-timestamps=yes",
    # In der Werbung haben Bild und Ton andere Nummern als im Film; ohne das bliebe beides stehen.
    # Und die neu beginnende Zeit hielte ffmpeg für einen Überlauf und rechnete 26 Stunden dazu.
    "--demuxer-lavf-o-append=seg_format_options=merge_pmt_versions=1:correct_ts_overflow=0",
    "--demuxer-lavf-o-append=correct_ts_overflow=0",
    "--demuxer-lavf-o-append=protocol_whitelist=file,http,https,tcp,tls,crypto,data",
    "--demuxer-max-back-bytes=300MiB",
]


def _read(url: str) -> str:
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=TIMEOUT_S, context=ssl.create_default_context()) as r:
        return r.read(20_000_000).decode("utf-8", "replace")


def _full(line: str, base: str) -> str:
    """Eine Zeile der Liste mit vollen Adressen, damit sie auch als Datei gilt."""
    if line.startswith("#"):
        return re.sub(r'URI="([^"]+)"', lambda m: f'URI="{urllib.parse.urljoin(base, m[1])}"', line)
    return urllib.parse.urljoin(base, line)


def parse(text: str, base: str) -> list[dict]:
    """Die Stücke: wo sie beginnen, wie lang sie sind, welcher Schlüssel gilt und was vor ihnen steht."""
    pieces, at, key, before, length = [], 0.0, "", [], 0.0
    for line in filter(None, map(str.strip, text.splitlines())):
        if line.startswith("#EXT-X-KEY"):
            key = _full(line, base)
        elif line.startswith("#EXTINF"):
            length = float(re.match(r"#EXTINF:([\d.]+)", line)[1])
            before.append(line)
        elif line.startswith("#EXT-X-DISCONTINUITY") and not line.startswith("#EXT-X-DISCONTINUITY-SEQUENCE"):
            before.append(line)
        elif not line.startswith("#"):
            pieces.append({"at": at, "length": length, "key": key, "lines": [*before, _full(line, base)]})
            at, before = at + length, []
    return pieces


class Pieces:
    def __init__(self, url: str, folder: str):
        self.folder = folder
        master = _read(url)
        found = re.findall(r"#EXT-X-STREAM-INF:([^\n]*)\n([^#\s]\S*)", master)
        if not found:
            raise ValueError("keine Abspielliste")
        attributes, video = max(found, key=lambda x: int((re.search(r"BANDWIDTH=(\d+)", x[0]) or [0, 0])[1]))
        audio = re.findall(r'#EXT-X-MEDIA:(TYPE=AUDIO[^\n]*?)URI="([^"]+)"', master)
        # Deutsch zuerst, sonst die erste.
        audio.sort(key=lambda x: 'LANGUAGE="de' not in x[0])
        self.attributes = attributes
        self.lists = {}
        for name, address in (("bild", video), *([("ton", audio[0][1])] if audio else [])):
            address = urllib.parse.urljoin(url, address)
            self.lists[name] = parse(_read(address), address)
        self.total = self.lists["bild"][-1]["at"] + self.lists["bild"][-1]["length"]

    def start(self, at: float) -> tuple[str, float]:
        """Schreibt die Listen ab dieser Stelle; zurück kommen die Datei und wo sie wirklich beginnt."""
        first = max((i for i, p in enumerate(self.lists["bild"]) if p["at"] <= at + 0.01), default=0)
        # Mitten in der Werbung angefangen fände mpv den Film danach nicht; also ab dem letzten Stück davor.
        while first and "METHOD=NONE" in self.lists["bild"][first]["key"]:
            first -= 1
        for name, pieces in self.lists.items():
            out, key = ["#EXTM3U", "#EXT-X-VERSION:3", f"#EXT-X-TARGETDURATION:{int(max(p['length'] for p in pieces)) + 1}", "#EXT-X-PLAYLIST-TYPE:VOD", "#EXT-X-MEDIA-SEQUENCE:0"], ""
            for p in pieces[first:]:
                if p["key"] != key:
                    key = p["key"]
                    out.append(key)
                out += p["lines"]
            self._write(f"{name}.m3u8", [*out, "#EXT-X-ENDLIST"])
        media = ['#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="ton",NAME="Deutsch",LANGUAGE="de",DEFAULT=YES,AUTOSELECT=YES,URI="ton.m3u8"'] if "ton" in self.lists else []
        bandwidth = re.search(r"BANDWIDTH=\d+", self.attributes)
        stream = f"#EXT-X-STREAM-INF:{bandwidth[0] if bandwidth else 'BANDWIDTH=1'}" + (',AUDIO="ton"' if media else "")
        return self._write("film.m3u8", ["#EXTM3U", *media, stream, "bild.m3u8"]), self.lists["bild"][first]["at"]

    def _write(self, name: str, lines: list[str]) -> str:
        path = os.path.join(self.folder, name)
        # Die Adressen tragen eine Sitzung; sie gehen sonst niemanden etwas an.
        with open(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")
        return path
