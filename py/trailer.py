"""Trailer von Filmen und Serien: liegen auf YouTube und kommen für den Kasten neben der offenen Hülle kurz auf dieses Gerät."""
import contextlib
import glob
import os
import re
import signal
import subprocess
import sys
import threading

APP = "io.mpv.Mpv"
YOUTUBE = re.compile(r"[\w-]{11}")
MAX_TRAILERS = 15
# Steams Oberfläche kann kein H.264; AV1 ist auch am kleinsten.
FORMAT = "/".join(f"bv*[vcodec^={codec}][height<=1080]+ba[ext=m4a]" for codec in ("av01", "vp9", "vp09"))
LONGEST_S = 60


class Trailer:
    def __init__(self, folder: str):
        self.folder = folder
        self.lock = threading.Lock()
        self.wanted = ""
        self.running: subprocess.Popen | None = None

    def get(self, video: str) -> str | None:
        """Die fertige Datei; beim ersten Mal dauert das einige Sekunden. Wer den nächsten will, wartet nicht auf den vorigen."""
        if not YOUTUBE.fullmatch(video):
            return None
        target = os.path.join(self.folder, f"{video}.mp4")
        if self.wanted != video:
            self.wanted = video
            if (old := self.running) is not None:
                self._stop(old)
        with self.lock:
            if os.path.exists(target):
                os.utime(target)
                return target
            return self._load(video, target) if self.wanted == video else None

    @staticmethod
    def _stop(running: subprocess.Popen):
        """Samt allem, was es gestartet hat."""
        with contextlib.suppress(ProcessLookupError):
            os.killpg(running.pid, signal.SIGKILL)

    def _load(self, video: str, target: str) -> str | None:
        os.makedirs(self.folder, exist_ok=True)
        # Was abgebrochen wurde, fängt neu an.
        for rest in glob.glob(os.path.join(self.folder, "neu-*")):
            os.remove(rest)
        work = os.path.join(self.folder, f"neu-{video}.mp4")
        command = ["nice", "-n", "10", "flatpak", "run", "--user", "--die-with-parent", f"--filesystem={self.folder}", "--command=yt-dlp", APP, "--quiet", "--no-warnings", "--no-playlist",
                   "--max-filesize", "300M", "--format", FORMAT, "--merge-output-format", "mp4", "--output", work.replace(".mp4", ".%(ext)s"), "--", f"https://www.youtube.com/watch?v={video}"]
        self.running = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True, start_new_session=True)
        try:
            _, said = self.running.communicate(timeout=LONGEST_S)
        except subprocess.TimeoutExpired:
            self._stop(self.running)
            _, said = self.running.communicate()
        good = self.running.returncode == 0 and os.path.exists(work)
        self.running = None
        if not good:
            if self.wanted == video:
                print("Trailer", video, said.strip()[-300:], file=sys.stderr, flush=True)
            return None
        os.replace(work, target)
        for old in sorted(glob.glob(os.path.join(self.folder, "*.mp4")), key=os.path.getmtime)[:-MAX_TRAILERS]:
            os.remove(old)
        return target
