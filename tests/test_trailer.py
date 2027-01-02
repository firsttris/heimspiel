import os
import sys
import tempfile
import threading
import time
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "py"))
import trailer

EINS, ZWEI = "aaaaaaaaaaa", "bbbbbbbbbbb"
# Steht für flatpak: schreibt nach kurzer Zeit die Datei, die hinter --output steht.
ATTRAPPE = """#!/bin/sh
echo start >> "$LISTE"
while [ "$1" != "--output" ]; do shift; done
case "$2" in *aaaaaaaaaaa*) sleep "$WARTE" ;; esac
[ -n "$KAPUTT" ] && exit 1
echo film > "$(echo "$2" | sed 's/%(ext)s/mp4/')"
"""


class TrailerTest(unittest.TestCase):
    def setUp(self):
        ordner = tempfile.TemporaryDirectory()
        self.addCleanup(ordner.cleanup)
        programm = os.path.join(ordner.name, "flatpak")
        with open(programm, "w") as f:
            f.write(ATTRAPPE)
        os.chmod(programm, 0o755)
        self.liste = os.path.join(ordner.name, "liste")
        vorher = dict(os.environ)
        self.addCleanup(lambda: (os.environ.clear(), os.environ.update(vorher)))
        os.environ.update(PATH=f"{ordner.name}:{vorher['PATH']}", LISTE=self.liste, WARTE="0", KAPUTT="")
        self.trailer = trailer.Trailer(os.path.join(ordner.name, "trailer"))

    def starts(self):
        with open(self.liste) as f:
            return len(f.readlines())

    def test_zweimal_gefragt_wird_nur_einmal_geladen(self):
        os.environ["WARTE"] = "0.3"
        antworten = []
        faeden = [threading.Thread(target=lambda: antworten.append(self.trailer.get(EINS))) for _ in range(2)]
        for f in faeden:
            f.start()
        for f in faeden:
            f.join()
        self.assertEqual(antworten[0], antworten[1])
        self.assertTrue(os.path.exists(antworten[0]))
        self.assertEqual(self.starts(), 1)

    def test_der_naechste_wartet_nicht_auf_den_vorigen(self):
        os.environ["WARTE"] = "5"
        erster = threading.Thread(target=self.trailer.get, args=(EINS,))
        erster.start()
        time.sleep(0.3)
        begin = time.monotonic()
        self.assertTrue(self.trailer.get(ZWEI))
        self.assertLess(time.monotonic() - begin, 2)
        erster.join()

    def test_ohne_trailer_und_bei_fremden_angaben_kommt_nichts(self):
        os.environ["KAPUTT"] = "1"
        self.assertIsNone(self.trailer.get(EINS))
        self.assertIsNone(self.trailer.get("../../etc/passwd"))

    def test_alte_werden_geloescht(self):
        trailer.MAX_TRAILERS, vorher = 1, trailer.MAX_TRAILERS
        self.addCleanup(setattr, trailer, "MAX_TRAILERS", vorher)
        alt = self.trailer.get(EINS)
        os.utime(alt, (1, 1))
        neu = self.trailer.get(ZWEI)
        self.assertEqual([os.path.exists(alt), os.path.exists(neu)], [False, True])


if __name__ == "__main__":
    unittest.main()
