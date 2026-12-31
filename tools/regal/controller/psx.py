import _sony
from _sony import P, BOUNDS

FACES = 24000
PRINTS = _sony.prints("#55565b") + [P.print("select", -0.105, 0.155, 0.085, 0.022, text="SELECT", color="#55565b"), P.print("start", 0.105, 0.155, 0.075, 0.022, text="START", color="#55565b")]
def parts():
    return _sony.parts("#b3b2b1", "#8d8d90", "#7d7d81", False)
