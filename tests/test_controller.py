"""Controller im Player: was geschieht, wenn einer mitten im Druck verschwindet. Die Geräte sind Leitungen statt /dev/input."""
import os
import time
import unittest
from unittest import mock

from hilfe import Fall

import film


class Controller(Fall):
    def setUp(self):
        super().setUp()
        self.ends, self.gone = {}, set()
        for patch in (mock.patch.object(film.glob, "glob", lambda _p: list(self.ends)), mock.patch.object(film.Pads, "_ioctl", staticmethod(self.ioctl)), mock.patch.object(film.os, "open", lambda path, _flags: self.ends[path][0])):
            patch.start()
            self.addCleanup(patch.stop)
        self.pads = film.Pads()

    def plug(self, name: str, steam: bool = False):
        read, write = os.pipe()
        os.set_blocking(read, False)
        self.ends[name] = (read, write, steam)
        self.pads.scan()
        return read

    def ioctl(self, fd: int, number: int, size: int) -> bytes:
        if fd in self.gone:
            raise OSError(19, "No such device")
        if number == 0x02:
            steam = next(s for r, _, s in self.ends.values() if r == fd)
            return film.struct.pack("4H", 3, *(film.STEAM_PAD if steam else (1, 1)), 1)
        keys = bytearray(size)
        keys[film.SOUTH // 8] |= 1 << film.SOUTH % 8
        return bytes(keys)

    def push(self, name: str, code: int, value: int) -> list[str]:
        read, write, _ = self.ends[name]
        os.write(write, film.EVENT.pack(0, 0, film.ABS, code, value))
        return self.pads.actions(read)

    def later(self) -> list[str]:
        with mock.patch.object(time, "monotonic", lambda now=time.monotonic(): now + 5):  # noqa: B008 - die Zeit von jetzt ist gemeint
            return self.pads.repeat()

    def test_gehalten_wiederholt_sich(self):
        self.plug("a")
        self.assertEqual(self.push("a", film.HAT_X, 1), ["vor"])
        self.assertEqual(self.later(), ["vor"])
        self.push("a", film.HAT_X, 0)
        self.assertEqual(self.later(), [])

    def test_ausgeschaltet_beim_spulen(self):
        """Geht der Controller beim Spulen aus, darf der Film nicht bis zum Ende weiterspulen."""
        fd = self.plug("a")
        self.push("a", film.HAT_X, 1)
        self.gone.add(fd)
        self.pads.scan()
        self.assertEqual(self.later(), [])

    def test_steams_controller_loest_den_echten_ab(self):
        """Kommt Steams Nachbildung dazu, zählt nur noch sie; das Loslassen am echten sieht dann niemand mehr."""
        self.plug("a")
        self.push("a", film.HAT_X, 1)
        self.plug("b", steam=True)
        self.assertEqual(list(self.pads.open), ["b"])
        self.assertEqual(self.later(), [])


if __name__ == "__main__":
    unittest.main()
