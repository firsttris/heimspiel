#!/usr/bin/env python3
"""Steam startet immer diesen einen Eintrag; welches Konsolenspiel gemeint ist, steht in start.json."""
import ctypes
import json
import os
import signal
import subprocess
import sys
import time

import beenden

awake = time.monotonic()
runtime = sys.argv[1]
job_file = os.path.join(runtime, "start.json")
try:
    with open(job_file, encoding="utf-8") as f:
        job = json.load(f)
    os.remove(job_file)
except (OSError, ValueError):
    sys.exit("Konsolenspiele werden aus Heimspiel gestartet.")


# Bei „Spiel beenden“ schickt Steam allen Programmen des Spiels SIGINT, gleich danach allen, die direkt an ihm hängen, SIGTERM,
# und bricht nach zwei Sekunden alles ab. RetroArch gibt beim zweiten Signal auf, und ohne den Vermittler von Flatpak stürzt es
# beim Sichern ab. Deshalb kommt hier alles an, und das Programm selbst wird genau einmal gebeten aufzuhören.
# Beim Herunterfahren bleibt mehr Zeit.
ENDS_S = 8
SIGNALS = (signal.SIGINT, signal.SIGTERM)
PR_SET_CHILD_SUBREAPER = 36


def stop(*_args):
    for sign in SIGNALS:
        signal.signal(sign, signal.SIG_IGN)
    raise SystemExit(0)


for sign in SIGNALS:
    signal.signal(sign, stop)
# Was sich vom Programm löst, hängt dann hier und nicht an Steam.
ctypes.CDLL(None).prctl(PR_SET_CHILD_SUBREAPER, 1, 0, 0, 0)
# Eigene Vorbereitung auf diesem Gerät, etwa Controller zuordnen
hook = os.path.expanduser("~/.config/heimspiel/vor-dem-start")
log = open(os.path.join(runtime, "start.log"), "w", encoding="utf-8")
print(job["argv"], file=log, flush=True)
if os.access(hook, os.X_OK):
    try:
        subprocess.run([hook], stdout=log, stderr=log, timeout=20)
    except (OSError, subprocess.TimeoutExpired) as e:
        print(e, file=log, flush=True)

print(f"Vorbereitet nach {time.monotonic() - awake:.2f} s", file=log, flush=True)
# Startet etwas zu schnell, wäre das Ladebild nur kurz aufgeblitzt.
time.sleep(max(0, job.get("hold", 0) - (time.monotonic() - awake)))
begin = time.time()
helper = None
if "lichii" in " ".join(job["argv"]).lower():  # zeigt sonst beim Laden erst sekundenlang seine Spieleliste
    helper = subprocess.Popen([sys.executable, "-I", os.path.join(os.path.dirname(os.path.abspath(__file__)), "verdecken.py"), "lichii"],
                              stdout=log, stderr=log)
program = None
try:
    program = subprocess.Popen(job["argv"], env={**os.environ, **job["env"]}, cwd=job["cwd"], stdout=log, stderr=log, start_new_session=True)
    print("Ende mit", program.wait(), file=log)
finally:
    if helper:
        helper.kill()
    try:
        with open(job["played"], encoding="utf-8") as f:
            played = json.load(f)
    except (OSError, ValueError):
        played = {}
    old = played.get(job["key"], {})
    played[job["key"]] = {"last": int(begin), "seconds": old.get("seconds", 0) + int(time.time() - begin)}
    os.makedirs(os.path.dirname(job["played"]), exist_ok=True)
    with open(job["played"] + ".neu", "w", encoding="utf-8") as f:
        json.dump(played, f, ensure_ascii=False)
    os.replace(job["played"] + ".neu", job["played"])
    if program:
        beenden.end(program, ENDS_S)
