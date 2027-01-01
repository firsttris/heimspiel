import _sony
from _sony import P, BOUNDS, FAR

FACES = 60000
PRINTS = _sony.prints("#c0c1c7", 0.245)
def parts():
    return _sony.parts("#151517", "#222225", "#242427", True, 0.245, 0.40, 0.25, home=True)
