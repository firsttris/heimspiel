"""Ein silberner DVD-Player, gebaut wie der für Blu-rays."""
import bluray
from bluray import BOUNDS, FACES, MOVE

PRINTS = bluray.title("DVD", "#4a4c52")
parts = lambda: bluray.parts("#a4a6ac", "#b9bbc1", "#c3c5ca", 0.28, "#3aa04a")
