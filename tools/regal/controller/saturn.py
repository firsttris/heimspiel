from _pad import *

P = Pad(1.02, 0.12)
BOUNDS, FACES = bounds(0.95, 1.12, 0.65), 24000
INK = "#d4d4d8"
LOW = ((0.33, 0.03), (0.49, 0.075), (0.645, 0.145))
UP = ((0.295, 0.165), (0.435, 0.215), (0.575, 0.285))
PRINTS = [P.print("logo", 0.0, 0.31, 0.24, 0.07, color=INK), P.print("start", 0.0, 0.10, 0.10, 0.028, text="START", color=INK),
          *[P.print(k, x + 0.035, y - 0.095, 0.034, 0.034, text=k.upper(), color=INK) for k, (x, y) in zip("abc", LOW)]]

def outline(u, v):
    a = np.abs(u)
    q = join(hyp(a - 0.47, v - 0.13) - 0.36, rect(u, v - 0.17, 0.47, 0.27), 0.06)
    x, y = turn(a - 0.63, v + 0.22, -16)
    return join(q, rect(x, y, 0.16, 0.27, 0.15), 0.09)
def parts():
    t = P.t
    def body(u, v, w):
        d = groove(pillow(outline(u, v), w, t + 0.05, t, 0.10), w + 0.04, 0.003, 0.006)
        return pocket(d, hyp(u + 0.47, v - 0.13) - 0.235, w, t - 0.018, 0.008)
    disc = lambda u, v, w: rise(hyp(u + 0.47, v - 0.13) - 0.215, w, 0.03, t + 0.008 - 0.5 * hyp(u + 0.47, v - 0.13) ** 2, 0.010)
    shoulders = lambda u, v, w: both(both(outline(u, v - 0.02), slab(np.abs(u), 0.26, 0.68), 0.01), both(slab(w, -0.07, 0.045), 0.30 - v), 0.016)
    solid = P.flat(body)
    return [("body", solid, "#1b1b1e", 0.40, 0.4), ("disc", P.flat(disc), "#0f0f11", 0.10, 0), ("shoulders", P.flat(shoulders), "#111113", 0.4, 0), ("pad", P.cross(-0.47, 0.13, 0.165, 0.05, 0.026), "#151517", 0.12, 0), ("low", P.knobs(LOW, 0.063, 0.024), "#34343a", 0.35, 0),
            ("up", P.knobs(UP, 0.046, 0.020), "#34343a", 0.35, 0), ("start", P.pills(((0.0, 0.155),), 0.055, 0.020), "#8d8f98", 0.4, 0), P.holder(solid, 0.72, 0.2, 0.05)]
