import _sony
from _sony import P, BOUNDS, FAR

FACES = 60000
PRINTS = _sony.prints("#a9aab0", 0.235, [P.print("analog", 0.0, 0.172, 0.078, 0.018, text="ANALOG", color="#a9aab0")])
def parts():
    return _sony.parts("#1c1c1e", "#262629", "#2a2a2d", True, 0.235, analog=True)
