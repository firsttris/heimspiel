"""Ordnung in den Rubriken, mit erfundenen Sendungen."""
import unittest
from unittest import mock

from hilfe import Fall

import rubriken
from titel import _title

NOW, DAY = 1_800_000_000, 86400


class Folgen(Fall):
    def episodes(self, *found: dict) -> list[dict]:
        page = rubriken.Rubriken(self.folder, self.at("data", ""), self.at("settings", ""))
        answer = {"title": _title("ard-serie:abc", kind="series", title="Abendschau"), "episodes": list(found), "endless": True}
        with mock.patch.object(page, "_ard_series", lambda *_a: answer), mock.patch("time.time", lambda: NOW):
            return page.series("ard-serie:abc")["episodes"]

    def test_jede_ausgabe_zaehlt(self):
        """Manche Sendung nennt jede Ausgabe gleich; erst der Tag unterscheidet sie."""
        found = self.episodes(*(_title(f"ard:tag-{n}", title="Abendschau", date=NOW - n * DAY) for n in range(5)))
        self.assertEqual([t["ref"] for t in found], [f"ard:tag-{n}" for n in range(5)])

    def test_dasselbe_steht_nur_einmal_da(self):
        found = self.episodes(
            _title("ard:a", title="Abendschau", date=NOW), _title("ard:b", title="Abendschau", date=NOW + 60), _title("ard:a", title="Abendschau", date=NOW),
            _title("ard:wolf-1", title="Der Wolf", date=NOW - DAY), _title("ard:wolf-2", title="Der Wolf", date=NOW - 9 * DAY))
        self.assertEqual([t["ref"] for t in found], ["ard:a", "ard:wolf-1"])


if __name__ == "__main__":
    unittest.main()
