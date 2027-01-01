#!/usr/bin/env python3
"""Steam startet immer diesen einen Eintrag; welches Konsolenspiel gemeint ist, steht in start.json."""
import json
import os
import signal
import subprocess
import sys
import time

awake = time.monotonic()
runtime = sys.argv[1]
job_file = os.path.join(runtime, "start.json")
try:
    with open(job_file, encoding="utf-8") as f:
        job = json.load(f)
    os.remove(job_file)
except (OSError, ValueError):
    sys.exit("Konsolenspiele werden aus Heimspiel gestartet.")


# So lange darf das Programm nach „Spiel beenden“ noch sichern: Emulatoren ihren Spielstand, der Player die Stelle im Film.
ENDS_S = 8


def stop(*_args):
    # Steam meldet sich womöglich mehrmals; ein zweites Mal soll das Sichern nicht abbrechen.
    signal.signal(signal.SIGTERM, signal.SIG_IGN)
    raise SystemExit(0)


signal.signal(signal.SIGTERM, stop)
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
    program = subprocess.Popen(job["argv"], env={**os.environ, **job["env"]}, cwd=job["cwd"], stdout=log, stderr=log)
    print("Ende mit", program.wait(), file=log)
finally:
    if program and program.poll() is None:
        program.terminate()
        try:
            program.wait(timeout=ENDS_S)
        except subprocess.TimeoutExpired:
            program.kill()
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
