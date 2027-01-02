"""Programme so beenden, dass sie noch sichern können."""
import os
import signal
import subprocess

# Diese starten nur ein anderes Programm und geben „Beenden“ nicht weiter: Ohne sie liefe es einfach allein weiter.
WRAPPERS = {"flatpak", "bwrap", "sh", "bash"}


def inside(pid: int) -> list[int]:
    """Das eigentliche Programm in seinen Hüllen."""
    try:
        with open(f"/proc/{pid}/comm") as f:
            if f.read().strip() not in WRAPPERS:
                return [pid]
        with open(f"/proc/{pid}/task/{pid}/children") as f:
            children = [int(child) for child in f.read().split()]
    except OSError:
        return [pid]
    return [found for child in children for found in inside(child)] or [pid]


def send(pids: list[int], sign: int):
    for pid in pids:
        try:
            os.kill(pid, sign)
        except OSError:
            pass


def end(process: subprocess.Popen, seconds: float = 5):
    """Bittet das Programm aufzuhören und wartet darauf. Die Hüllen enden danach von selbst; was nicht hört, wird abgebrochen."""
    if process.poll() is not None:
        return
    programs = inside(process.pid)
    send(programs, signal.SIGTERM)
    try:
        process.wait(timeout=seconds)
    except subprocess.TimeoutExpired:
        send(programs, signal.SIGKILL)
        process.kill()
        process.wait()
